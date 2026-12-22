import {test} from "node:test";
import assert from "node:assert/strict";
import {
  DioramaCamera, hitTestDiorama, renderDioramaOverlay2D
} from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import {commorraghAsset} from "../module/apps/sector/webway/diorama/commorragh-assets.mjs";
import {
  workshopPoint, workshopBounds, pickWorkshop, workshopGhosts, workshopMatrix
} from "../module/apps/sector/webway/workshop/viewport.mjs";

const near=(a,b)=>assert.ok(Math.abs(a-b)<.00015,`${a} ≠ ${b}`);
const place=(kitId,options={})=>({kitId,id:kitId,name:kitId,x:0,y:0,z:0,scale:1,...options});
function camera(plan=false) {
  const c=new DioramaCamera();
  c.resize(1192,831);
  c.setWorkshop(true);
  c.setPlan(plan);
  c.jumpTo({tx:0,ty:0,tz:0,dist:48,yaw:.33,pitch:.62});
  return c;
}

test("Рабочая плоскость при вращении и на плане, включая точки за горизонтом",()=>{
  for(const plan of [true,false]){
    const c=camera(plan);
    for(const y of [-7,0,9]){
      const p=c.projectWorld(5.25,y,-4.75);
      const q=workshopPoint(c,p.x,p.y,y);
      near(q.x,5.25);
      near(q.z,-4.75);
    }
    assert.equal(workshopPoint(c,NaN,115),null);
  }
  const c=camera();
  c.jumpTo({pitch:0,dist:35,ty:2});
  assert.equal(workshopPoint(c,c.vw/2,c.vh/2,0),null);
  assert.equal(workshopPoint(c,c.vw/2,c.vh*.14,0),null);
});

test("Пределы панорамирования и охват всего поля 500 × 500",()=>{
  for(const plan of [true,false]){
    const c=camera(plan);
    c.resize(810,1120);
    c.fitWorkshop({width:500,depth:500});
    for(const x of [-250,250]) for(const z of [-250,250]){
      const p=c.projectWorld(x,0,z);
      assert.ok(p.visible && p.x>=0 && p.x<=c.vw && p.y>=0 && p.y<=c.vh);
    }
    c.panByPixels(500,0);
    assert.ok(Math.abs(c.tx)>85);
    c.jumpTo({dist:1.75});
    near(c.dist,1.75);
    c.setWorkshop(false);
    assert.equal(c.minDist,10);
    assert.equal(c.maxDist,340);
  }
});

test("Повернутый пролёт выбирается внутри контура, учитывается передний объект",()=>{
  const c=camera(true);
  const wall=place("wall",{scaleX:2,scaleZ:.5,rotationY:Math.PI*.5});
  const data={workshop:true,nodes:[wall]};
  const pick=(x,z)=>{
    const p=c.projectWorld(x,0,z);
    return pickWorkshop(c,data,p.x,p.y);
  };
  assert.equal(pick(.21,7.99),"wall");
  assert.equal(pick(.31,0),"");
  assert.equal(pick(6,.1),"");
  assert.equal(pick(.03,8.05),"");
  data.nodes.unshift(place("crate",{y:8}));
  assert.equal(pick(0,0),"crate");
  const p=c.projectWorld(0,0,0);
  assert.equal(hitTestDiorama(p.x,p.y,c,data),"crate");
  c.setPlan(false); c.jumpTo({yaw:0,pitch:0,ty:2,dist:25});
  data.nodes=[place("gate",{z:-8}),place("wall",{z:4})];
  assert.equal(pickWorkshop(c,data,c.vw/2,c.vh/2),"wall");
});

test("Габариты и матрицы точны при растяжении моделей каталога и GLB",()=>{
  const scale={scale:2,scaleX:.5,scaleY:3,scaleZ:1.5,rotationY:1.2,y:8};
  const n=place("wall",scale),box=workshopBounds(n);
  near(box.low,8);near(box.top,32);near(box.w,8);near(box.d,3);
  const m=workshopMatrix(n,new Float32Array(16));
  near(Math.hypot(...m.slice(0,3)),1);
  near(m[5],6);
  near(Math.hypot(...m.slice(8,11)),3);
  const glb=place("",{archetype:"kabal_spire",...scale}),spec=commorraghAsset(glb);
  assert.ok(spec);
  const b=workshopBounds(glb);
  near(b.d,b.w*3);
  workshopMatrix(glb,m,spec);
  near(Math.hypot(...m.slice(0,3)),spec.scale);
  near(m[5],spec.scale*6);
  near(Math.hypot(...m.slice(8,11)),spec.scale*3);
});

test("Предпросмотр ряда подгоняет длину либо соблюдает заданный шаг",()=>{
  const w={edit:true,ghost:place("wall",{lineStart:{x:-13,z:0},x:13})};
  const row=workshopGhosts(w);
  assert.equal(row.length,3);
  near(row[0].x-workshopBounds(row[0]).w*.5,-13);
  near(row[2].x+workshopBounds(row[2]).w*.5,13);
  w.spacing=4;
  assert.equal(workshopGhosts(w).length,7);
  w.map={nodes:new Array(798)};
  assert.deepEqual(workshopGhosts(w),[]);
  assert.deepEqual(workshopGhosts({...w,edit:false}),[]);
});

test("Метки в плане и объёме показываются при наведении, выборе и явном включении",()=>{
  const c=camera(), data={workshop:true,nodes:[place("crate")]};
  const ctx=new Proxy({measureText:t=>({width:t.length*7})},{get:(target,key)=>target[key]??(()=>{})});
  const canvas={width:0,height:0,getContext:()=>ctx};
  for(const plan of [true,false]){
    c.setPlan(plan);
    const render=workshop=>renderDioramaOverlay2D(canvas,c,data,{workshop});
    assert.equal(render({}).length,0);
    assert.equal(render({hovered:"crate"})[0].id,"crate");
    assert.equal(render({edit:true,selected:["crate"]})[0].id,"crate");
    data.nodes[0].showLabel=true;
    assert.equal(render({})[0].id,"crate");
    data.nodes[0].showLabel=false;
  }
});
