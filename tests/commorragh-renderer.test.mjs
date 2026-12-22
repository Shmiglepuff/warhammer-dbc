import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DioramaCamera, hitTestDiorama, renderDioramaOverlay2D
} from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import { COMMORRAGH_DATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { DIORAMA_VERT_STRIDE } from "../module/apps/sector/webway/webway-diorama-meshes.mjs";
import {
  buildCityAqueduct, buildCityCrossing, buildCitySkimmer, buildSolarCage, riverCourse
} from "../module/apps/sector/webway/diorama/commorragh-works.mjs";
import { commorraghAsset, COMMORRAGH_ASSETS } from "../module/apps/sector/webway/diorama/commorragh-assets.mjs";
import { paintRoutes, metalTint } from "../module/apps/sector/webway/diorama/commorragh-plan.mjs";
import { COMMORRAGH_FACTIONS } from "../module/apps/sector/webway/webway-diorama-data.mjs";

function camera(plan = false) {
  const cam = new DioramaCamera();
  cam.resize(1040, 750);
  cam.setPlan(plan);
  return cam;
}

function checkMesh(mesh) {
  const count = mesh.vertices.length / DIORAMA_VERT_STRIDE;
  assert.ok(Number.isInteger(count) && count > 0);
  assert.ok(mesh.vertices.every(Number.isFinite));
  assert.ok(mesh.indices.length > 0 && mesh.indices.length % 3 === 0);
  assert.ok(mesh.indices.every(n => n >= 0 && n < count));
}

function surface() {
  const angles = [], strokes = [];
  const ctx = new Proxy({
    fillText() {}, measureText: text => ({ width: text.length * 7 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    rotate: angle => angles.push(angle),
    stroke() { strokes.push(this.strokeStyle); }
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  return { canvas, ctx, angles, strokes };
}

describe("Комморра — камера, план, диорама", () => {
  it("совмещает точки на разных высотах и восстанавливает объёмную камеру", () => {
    const cam = camera();
    const matrix = [...cam.viewProj];
    cam.setPlan(true);
    const a=cam.projectWorld(12,-44,7), b=cam.projectWorld(12,48,7);
    assert.deepEqual([a.x,a.y,a.scale],[b.x,b.y,b.scale]);
    assert.ok(a.depth > b.depth);
    assert.deepEqual(cam.screenToStratumPoint(a.x,a.y,13),{x:12,y:13,z:7});
    cam.setPlan(false);
    assert.deepEqual([...cam.viewProj],matrix);
  });

  it("при перемещении камеры на плане курсор остаётся привязан к координатам", () => {
    const cam = camera(true);
    const p0 = cam.projectWorld(0,0,0);
    cam.orbitByPixels(73,-19);
    const p1 = cam.projectWorld(0,0,0);
    assert.ok(Math.abs(p0.x+73-p1.x)<.001 && Math.abs(p0.y-19-p1.y)<.001);
    const drag = cam.intersectCameraPlane(p1.x,p1.y,0,-13,0);
    assert.ok(Math.abs(drag[0])<.001 && drag[1]===-13 && Math.abs(drag[2])<.001);
  });

  it("охватывает все точки пресета и после полёта позволяет попасть в их метки", () => {
    for (const usePlan of [true,false]) {
      const cam=camera(usePlan);
      cam.fitNodes(COMMORRAGH_DATA.nodes,{animated:true});
      for(let i=0;i<20;i++) cam.step(.05);
      assert.equal(cam.fly,null);
      for(const n of COMMORRAGH_DATA.nodes) {
        const p=cam.projectWorld(n.x,n.y,n.z);
        assert.ok(p.x>0 && p.x<cam.vw && p.y>0 && p.y<cam.vh && p.visible);
      }
      const {canvas}=surface();
      const labels=renderDioramaOverlay2D(canvas,cam,COMMORRAGH_DATA,{});
      assert.ok(labels.length>=4);
      for(const a of labels) {
        assert.equal(hitTestDiorama((a.x1+a.x2)/2,(a.y1+a.y2)/2,cam,COMMORRAGH_DATA,labels),a.id);
        assert.ok(a.x1>=0 && a.x2<=cam.vw && a.y1>=0 && a.y2<=cam.vh);
        for(const b of labels) if(a!==b) {
          assert.ok(a.x2<=b.x1 || a.x1>=b.x2 || a.y2<=b.y1 || a.y1>=b.y2);
        }
      }
    }
  });

  it("смена доступных мест инвалидирует кэш независимо от числа меток", () => {
    const cam=camera(true), {canvas}=surface();
    const data=id=>({id:"commorragh",nodes:[{id,name:id,x:0,y:0,z:0}],links:[]});
    const old=renderDioramaOverlay2D(canvas,cam,data("old"),{});
    const recent=renderDioramaOverlay2D(canvas,cam,data("new"),{});
    assert.equal(old[0].id,"old");
    assert.equal(recent[0].id,"new");
  });

  it("стрелка пути учитывает обратное движение, тайный проход не рисуется у игрока", () => {
    const cam=camera();
    const a={id:"a",x:-15,y:1,z:0}, b={id:"b",x:15,y:1,z:0};
    const byId=new Map([[a.id,a],[b.id,b]]);
    const link={id:"door",fromId:a.id,toId:b.id,type:"webway"};
    function render(meta,ids) {
      const {ctx,angles,strokes}=surface();
      paintRoutes(ctx,cam,{links:[{...link,...meta}]},byId,{path:{ids,edges:["door"]}},1040,750);
      return {angles,strokes};
    }
    const a1=render({},["a","b"]).angles[0], a2=render({},["b","a"]).angles[0];
    assert.ok(Math.abs(Math.cos(a1-a2)+1)<.00001);
    assert.equal(render({hidden:true},["a","b"]).strokes.length,0);
    assert.equal(render({closed:true},["a","b"]).angles.length,0);
  });

  it("у 25 архетипов и вариантов районов есть две степени детализации GLB", () => {
    const entries = Object.values(COMMORRAGH_ASSETS);
    assert.ok(entries.length>=25);
    for(const entry of entries) {
      assert.ok(entry.scale>0 && entry.file!==entry.lodFile);
      for(const file of [entry.file,entry.lodFile]) {
        const url=new URL("../assets/sector/models/webway/"+file,import.meta.url);
        const b=readFileSync(url);
        assert.equal(b.readUInt32LE(0),0x46546c67);
        assert.equal(b.readUInt32LE(4),2);
        assert.equal(b.readUInt32LE(8),b.length);
      }
    }
    const n={archetype:"subrealm_island",origin:10};
    assert.equal(commorraghAsset(n),commorraghAsset({...n,origin:-1,modelVariant:"river"}));
    assert.equal(commorraghAsset({...n,glbFile:"custom.glb"}),null);
  });

  it("четыре вида переходов поддерживают закрытие и вертикальные пролёты", () => {
    const a={x:1,y:2,z:3};
    for(const type of ["chainbridge","skybridge","webway","raid_route"]) {
      for(const b of [{x:24,y:-1,z:-15},{...a,y:23}]) {
        for(const closed of [false,true]) checkMesh(buildCityCrossing({type,closed},a,b).mesh);
      }
    }
    checkMesh(buildCitySkimmer());
    checkMesh(buildSolarCage());
  });

  it("доля оспариваемой территории разделяется между кабалами на плане и в объёме", () => {
    const nodes=[{id:"throne",x:0,y:0,z:0,factionId:"black_heart",claimantId:"dying_sun",influence:64}];
    for (const plan of [true,false]) {
      const {ctx,strokes} = surface();
      paintRoutes(ctx,camera(plan),{id:"commorragh",nodes,links:[]},new Map(),{showTerritories:true},1040,750);
      assert.ok(strokes.includes(metalTint(COMMORRAGH_FACTIONS.black_heart.color)));
      assert.ok(strokes.includes(metalTint(COMMORRAGH_FACTIONS.dying_sun.color)));
    }
  });

  it("река проходит через заданные переправы и сохраняет контур для игрока", () => {
    const a={x:-19,y:20,z:47,origin:10};
    const b={x:-30,y:-7,z:5,modelVariant:"river"};
    const visible={...a,origin:-1,modelVariant:"river"};
    assert.deepEqual(riverCourse([a]),riverCourse([visible]));
    for(const p of [a,b]) assert.ok(riverCourse([a,b]).some(v=>v[0]===p.x && v[1]===p.y-3 && v[2]===p.z));
    for (const points of [[],[a],[a,b]]) checkMesh(buildCityAqueduct(points));
  });
});
