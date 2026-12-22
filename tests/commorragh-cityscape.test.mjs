import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSkyDistricts } from "../module/apps/sector/webway/diorama/commorragh-quarters.mjs";
import { CityFlights, cityVessel, flightFrame, linkFlies } from "../module/apps/sector/webway/diorama/commorragh-traffic.mjs";
import { CityLighting } from "../module/apps/sector/webway/diorama/commorragh-lighting.mjs";
import { buildCityCrossing } from "../module/apps/sector/webway/diorama/commorragh-works.mjs";
import { eventShape } from "../module/apps/sector/webway/diorama/commorragh-conflict.mjs";
import {
  computeDioramaLinkControl, DIORAMA_VERT_STRIDE
} from "../module/apps/sector/webway/webway-diorama-meshes.mjs";

function checkMesh(m) {
  assert.ok(m.vertices.every(Number.isFinite));
  assert.equal(m.vertices.length % DIORAMA_VERT_STRIDE,0);
  assert.ok(m.indices.length>0 && m.indices.length%3===0);
  assert.ok(m.indices.every(i=>i<m.vertices.length/DIORAMA_VERT_STRIDE));
}

test("Дальние районы воспроизводятся детерминированно без данных кампании",()=>{
  const sets=buildSkyDistricts();
  assert.equal(sets.length,5);
  assert.deepEqual(sets,buildSkyDistricts());
  assert.equal(sets.slice(0,3).reduce((n,s)=>n+s.placements.length/9,0),3507);
  for (const {mesh,placements} of sets) {
    checkMesh(mesh);
    assert.ok(placements.every(Number.isFinite));
    assert.equal(placements.length%9,0);
    for(let i=0;i<placements.length;i+=9) {
      assert.ok(placements[i+3]>0 && placements[i+4]>0 && placements[i+5]>0 && placements[i+8]>0);
    }
  }
});

test("Движение по направлению и высоте, включая вертикальный тоннель",()=>{
  const out=new Float32Array(16);
  assert.equal(flightFrame(out,[3,4,5],0,0,0,0,1),false);
  for(const vector of [[0,2,0],[0,-4,0],[2,5,-3],[-1,0,2]]) {
    assert.ok(flightFrame(out,[3,4,5],...vector,.32,1));
    assert.ok(out.every(Number.isFinite));
    assert.deepEqual([...out.slice(12)],[3,4,5,1]);
    for (const i of [0,4,8]) {
      assert.ok(Math.abs(Math.hypot(...out.slice(i,i+3))-1)<1e-5);
      const j=(i+4)%12;
      assert.ok(Math.abs(out[i]*out[j]+out[i+1]*out[j+1]+out[i+2]*out[j+2])<1e-5);
    }
  }
});

const a={x:0,y:0,z:0},b={x:32,y:0,z:0};
const route=(type,extra={})=>{
  const link={type,...extra};
  return {link,ctrl:computeDioramaLinkControl(link,a,b),fromStratum:"high",toStratum:"low"};
};

test("Распределение рейсов, односторонние переходы, закрытие и фильтры ярусов",()=>{
  const fleet=new CityFlights(x=>x);
  const links=["skybridge","chainbridge","raid_route"].map(t=>route(t,{oneway:true}));
  fleet.update([],links,null,7.6);
  assert.equal(fleet.count,3);
  assert.equal(fleet.pool[0].gpu,fleet.fleet.patrol);
  assert.equal(fleet.pool[1].gpu,fleet.fleet.barge);
  assert.equal(fleet.pool[2].gpu,fleet.fleet.raider);
  for(const unit of fleet.pool.slice(0,3)) assert.ok(unit.mat[8]>0);
  fleet.update([],links,new Set(["high"]),7.6);
  assert.equal(fleet.count,0);
  for(const skip of [{closed:true},{hidden:true},{gmOnly:true},{rift:true,damage:55}]){
    assert.ok(!linkFlies(skip));
    fleet.update([],[route("raid_route",skip)],null,7.6);
    assert.equal(fleet.count,0);
  }
  const arena={node:{...a,archetype:"skyboard_coliseum",stratum:"middle"}};
  fleet.update([arena],[],null,7.6);
  assert.equal(fleet.count,3);
  assert.ok(fleet.pool.slice(0,3).every(v=>v.gpu===fleet.fleet.racer));
  fleet.update([arena],[],new Set(["low"]),7.6);
  assert.equal(fleet.count,0);
});

test("Летательные аппараты и осадный отряд содержат валидные треугольники",()=>{
  for(const k of ["raider","patrol","barge","racer"]) checkMesh(cityVessel(k));
  for(const k of ["fire","uprising","siege"]) checkMesh(eventShape(k,"black_heart"));
});

test("Брешь обрывает пролёт и обнажает арматуру на обоих краях",()=>{
  for(const type of ["skybridge","chainbridge"]) {
    const broken=buildCityCrossing({type,rift:true,damage:75},a,b).mesh;
    checkMesh(broken);
    for(let i=0;i<broken.vertices.length;i+=DIORAMA_VERT_STRIDE) {
      const x=broken.vertices[i];
      assert.ok(x<15 || x>17);
    }
    assert.ok(broken.indices.length>buildCityCrossing({type,closed:true},a,b).mesh.indices.length);
  }
});

test("Свет и тени берутся только с видимых ярусов, даже при смене фильтра",()=>{
  const rig=Object.create(CityLighting.prototype);
  Object.assign(rig,{lamps:new Float32Array(24),sources:Array.from({length:3},()=>new Float32Array(4)),
    sun:new Float32Array(3),view:new Float32Array(16),clip:new Float32Array(16),proj:new Float32Array(16)});
  const entries=[.6,1.9,1.4,.4,1.6].map(scale=>({node:{...a,x:scale*10,stratum:"ilmaea",archetype:"ilmaea_sun",scale}}));
  entries.push({node:{...b,stratum:"low",siege:true}});
  const r={_nodeEntries:entries};
  rig.update(r,null,3);
  assert.equal(rig.count,3);
  assert.deepEqual(rig.sources.map(v=>v[0]),[19,16,14]);
  assert.ok(rig.lamps[3]>0);
  rig.update(r,new Set(),4);
  assert.equal(rig.count,0);
  assert.ok(rig.lamps.every(v=>v===0));
  rig.update(r,new Set(["ilmaea"]),5);
  assert.equal(rig.count,3);
  assert.ok(rig.lamps.every(v=>v===0));
});
