import test from "node:test";
import assert from "node:assert/strict";
import { COMMORRAGH_DATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { createWorkspace, makeMap, assets, piece, record, rewind, templates } from "../module/apps/sector/webway/workshop/model.mjs";
import { ARCH_MODES, ARCH_STYLES, planArchitecture, applyArchitecture } from "../module/apps/sector/webway/workshop/architect.mjs";
import { validateMap, normalizeMap, projectMaps, MAP_LIMITS } from "../module/apps/sector/webway/workshop/data.mjs";
import { STYLES } from "../module/apps/sector/webway/workshop/district-data.mjs";
import { floorAt, deckY, decksAt } from "../module/apps/sector/webway/workshop/walking.mjs";
import { plainTerrain } from "../module/apps/sector/webway/workshop/terrain.mjs";
import { scenesForDistrict } from "../module/apps/sector/webway/workshop/set-dressing.mjs";

const parent=COMMORRAGH_DATA.nodes.find(n=>n.id==="corespur-black-heart");
const empty=()=>createWorkspace(normalizeMap(makeMap(parent,"Чертёж","empty",120)),true);
const ps=(...positions)=>positions.map(([x,z,y])=>({x,z,y}));
const route=ps([-23,13],[15,13],[15,-21]);
const contour=ps([-20,15],[20,15],[20,-15],[0,-15],[0,-2],[-20,-2]);
const residents=n=>/^citizen(-|$)/.test(n.kitId);
const shape=nodes=>nodes.map(({groupId,id,...fields})=>fields);
const close=(v,target,e=.06)=>assert.ok(Math.abs(v-target)<e,v+" ≠ "+target);

test("All districts have a recognisable exterior and all templates leave people to the GM",()=>{
  assert.deepEqual(ARCH_STYLES.map(([id])=>id),STYLES);
  const found=new Set();
  for(const n of COMMORRAGH_DATA.nodes){
    if(n.archetype==="ilmaea_sun")continue;
    const map=validateMap(makeMap(n,"","metropolis",320,n.id));
    found.add(map.style);
    assert.ok(!map.nodes.some(residents));
    assert.ok(map.nodes.every(v=>!v.kitId||assets.has(v.kitId)));
    assert.ok(map.nodes.length<=480);
    assert.ok(map.nodes.some(o=>o.name===n.name&&!o.kitId));
    assert.ok(map.nodes.some(o=>o.inverted&&o.kitId));
  }
  assert.deepEqual(found,new Set(STYLES));
  for(const [type] of templates)assert.equal(makeMap(parent,"",type).nodes.some(residents),false,type);
});

test("Koršpur canal walks climb from the yards and cross above the existing public thoroughfare",()=>{
  for(const size of [240,291,320,500]){
    const map=makeMap(parent,"","metropolis",size,parent.id);
    const data={workshopMap:map,nodes:map.nodes},s=size/320,v=Math.min(s,1);
    for(const dir of [-1,1]){
      const x=38.6*dir*s;
      const under=decksAt(data,x,30*s);
      assert.ok(under.some(y=>y<.2));
      assert.ok(under.some(y=>y>9*v));
      let y=0;
      for(let z=55;z>=-38;z-=.25){
        const next=floorAt(data,x,z*s,y);
        assert.ok(Math.abs(y-next)<.32);
        y=next;
        if(z===30)close(y,9.6*v);
        if(z===-1){
          close(y,16.6*v);
          let branch=y;
          for(let u=38.6;u<85;u+=.25)branch=floorAt(data,u*dir*s,-s,branch);
          close(branch,8*v,.2);
        }
      }
      close(y,8*v,.2);
    }
  }
});

test("Custom relief is baked before the overhead promenades so ramps stay connected",()=>{
  for(const kind of ["flat","acropolis","terraces","ruins","crater","canyon"]){
    const map=validateMap(makeMap(parent,"","metropolis",320,parent.id,kind));
    const data={workshopMap:map,nodes:map.nodes};
    let y=0;
    for(let z=55;z>=-38;z-=.25){
      const next=floorAt(data,38.6,z,y);
      assert.ok(Math.abs(y-next)<.35,kind+" at "+z);
      y=next;
      if(z===30)close(y,kind==="flat"?7.6:9.6);
      if(z===-1)close(y,kind==="flat"?12.8:16.6);
    }
    close(y,kind==="flat"?0:8,.2);
    if(kind==="flat"){
      assert.equal(map.terrain,undefined);
      assert.equal(map.nodes.some(n=>n.kitId==="stairs"),false);
    }
  }
});

test("Every drawing mode produces editable, reproducible geometry in all ten styles",()=>{
  for(const [style] of ARCH_STYLES)for(const [mode] of ARCH_MODES){
    const w=empty(),points=mode==="building"?contour:route;
    const before=JSON.stringify(w.map),settings={mode,style,seed:"Игла",density:.84,floors:3,width:8};
    const a=planArchitecture(w,points,settings),b=planArchitecture(w,points,settings);
    assert.deepEqual(shape(a.nodes),shape(b.nodes));
    assert.equal(JSON.stringify(w.map),before);
    assert.ok(a.nodes.length>0,style+"/"+mode);
    assert.ok(a.nodes.every(n=>n.layerId===w.layer&&n.groupId===a.nodes[0].groupId&&assets.has(n.kitId)&&!residents(n)));
    assert.equal(w.selected.length,0);
    applyArchitecture(w,a);
    assert.deepEqual(w.selected,w.map.nodes.map(n=>n.id));
    validateMap(w.map);
  }
});

test("Adaptive streets turn a void into a bridge and honour lifted control points in both directions",()=>{
  const w=empty();
  w.map.terrain=plainTerrain();
  w.map.terrain.paint.fill(5);
  const bridges=planArchitecture(w,ps([-18,0],[18,0]),{mode:"street",width:5});
  assert.equal(bridges.nodes.length,4);
  for(const n of bridges.nodes){
    assert.match(n.kitId,/^bridge/);
    close(deckY(n,n.x,n.z),.074);
  }
  for(const [a,b] of [[0,9],[9,0]]){
    const ramp=planArchitecture(w,ps([0,0,a],[6,-6,b]),{}).nodes[0];
    assert.match(ramp.kitId,/^stairs/);
    close(deckY(ramp,0,0),a+.074);
    close(deckY(ramp,6,-6),b+.074);
  }
  const gentle=planArchitecture(w,ps([0,0,1],[9,0,1.3]),{}).nodes[0];
  assert.ok(gentle.tiltZ>0);
  close(deckY(gentle,0,0),1.074);
  close(deckY(gentle,9,0),1.374);
  const pipe=planArchitecture(w,ps([0,0,0],[6,0,6]),{mode:"utility"}).nodes[0];
  close(pipe.tiltZ,45);
  close(pipe.scaleX,Math.SQRT2);
  w.map.terrain=plainTerrain();
  w.map.terrain.heights[32*65+32]=3;
  const climb=planArchitecture(w,ps([-4,0],[4,0]),{density:0});
  assert.ok(climb.nodes.length>1);
  assert.ok(climb.nodes.some(n=>deckY(n,0,0)>3));
});

test("A damage stroke skips locks and other layers. Stale plans are rejected and undo restores the exact building",()=>{
  const w=empty(),hit=piece("tenement",w.layer),lock=piece("shack",w.layer,2),other=piece("watch","layer0",-1);
  hit.notes="Личные записи";
  lock.locked=true;
  w.map.nodes.push(hit,lock,other);
  const before=JSON.stringify(w.map),plan=planArchitecture(w,ps([0,0]),{mode:"damage",width:8});
  assert.deepEqual(plan.changes.map(n=>n.id),[hit.id]);
  hit.locked=true;
  assert.throws(()=>applyArchitecture(w,plan),/заблокирован/);
  hit.locked=false;
  applyArchitecture(w,plan);
  assert.equal(w.map.nodes[0].notes,hit.notes);
  assert.match(w.map.nodes[0].kitId,/^ruin/);
  assert.deepEqual(w.map.nodes.slice(1,3),[lock,other]);
  assert.ok(record(w,before,[]));
  rewind(w);
  assert.equal(JSON.stringify(w.map),before);
});

test("No partial writes on a crossing footprint, hidden layer, preview, or exhausted map budget",()=>{
  const w=empty();
  assert.throws(()=>planArchitecture(w,ps([0,0],[12,12],[12,0],[0,12]),{mode:"building"}),/пересекает/);
  const layer=w.map.layers.find(l=>l.id===w.layer);
  layer.visible=false;
  assert.throws(()=>planArchitecture(w,route,{}),/слой/);
  layer.visible=true;w.preview=true;
  assert.throws(()=>planArchitecture(w,route,{}),/слой/);
  w.preview=false;
  w.map.nodes=Array.from({length:MAP_LIMITS.nodes-1},()=>piece("lamp",w.layer,-39,0,-15));
  const before=JSON.stringify(w.map);
  assert.throws(()=>planArchitecture(w,route),/Не хватает/);
  assert.equal(JSON.stringify(w.map),before);
});

test("Event sets are independent editable layers. Only the current set is public and edits survive repeated setup",()=>{
  const m=makeMap(parent,"","metropolis",320,parent.id),base=m.nodes.length;
  assert.equal(scenesForDistrict(m),m);
  assert.equal(m.layers.length,9);
  const draft=m.nodes.at(-1);
  draft.name="Ручная работа"; draft.locked=true;
  const saved=JSON.stringify(m);
  scenesForDistrict(m);
  assert.equal(JSON.stringify(m),saved);
  for(const phase of ["normal","reception","alarm","assault","ruins","breach"]){
    const [active]=projectMaps([{...m,syncCity:false,phase,gmOnly:false}]);
    const event=active.nodes.slice(base);
    if(phase==="normal")assert.equal(event.length,0);
    else {
      assert.ok(event.length>8);
      assert.ok(event.every(o=>o.layerId==="district-stage-"+phase));
      if(phase==="alarm")assert.ok(event.some(o=>o.kitId==="wall-5"));
      if(phase==="assault")assert.ok(event.some(o=>o.kitId.startsWith("barricade")));
      if(phase==="ruins")assert.ok(event.some(o=>o.kitId.startsWith("rubble")));
      if(phase==="breach")assert.ok(event.some(o=>o.name===draft.name));
    }
  }
});

test("Event sets respect capacity and cannot disclose the location of a private gate",()=>{
  const m=empty().map;
  m.nodes.push({...piece("gate",m.layers[0].id,31,0,9),gmOnly:true});
  const copy=structuredClone(m);
  for(let i=4;i<MAP_LIMITS.layers;i++)copy.layers.push({id:"l"+i,visible:true});
  const before=JSON.stringify(copy);
  assert.throws(()=>scenesForDistrict(copy),/слоёв/);
  assert.equal(JSON.stringify(copy),before);
  scenesForDistrict(m);
  const [publicMap]=projectMaps([{...m,gmOnly:false,phase:"alarm"}]);
  assert.ok(publicMap.nodes.every(n=>n.x!==31&&n.kitId!=="wall-5"));
});

test("A future barricade leaves room for a market stall on an ordinary day",()=>{
  const w=empty(),o={mode:"market",width:3};
  w.map.layers[2].when="assault";
  w.map.nodes.push(piece("barricade",w.map.layers[2].id));
  assert.equal(planArchitecture(w,ps([0,0]),o).nodes.length,1);
  w.map.phase="assault";
  assert.equal(planArchitecture(w,ps([0,0]),o).nodes.length,0);
});
