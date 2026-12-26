import test from "node:test";
import assert from "node:assert/strict";
import { COMMORRAGH_DATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { makeMap, assets } from "../module/apps/sector/webway/workshop/model.mjs";
import { validateMap, projectMaps, MAP_LIMITS } from "../module/apps/sector/webway/workshop/data.mjs";
import { scenesForDistrict } from "../module/apps/sector/webway/workshop/set-dressing.mjs";
import { skylineTemplates } from "../module/apps/sector/webway/workshop/skyline-plan.mjs";
import { districtStyle } from "../module/apps/sector/webway/workshop/quarters.mjs";
import { deckProfiles, lowerDeck, lowerLayer } from "../module/apps/sector/webway/workshop/gravity.mjs";
import { deckY, decksAt } from "../module/apps/sector/webway/workshop/walking.mjs";
import { fleet } from "../module/apps/sector/webway/workshop/motion.mjs";

const parent=COMMORRAGH_DATA.nodes.find(n=>n.id==="corespur-black-heart");
const templates=skylineTemplates.slice(1).map(([id])=>id);
const top=n=>deckProfiles.has(n.kitId)&&["sky-landing","layer0"].includes(n.layerId);
const altitude=n=>deckY(n,n.x,n.z);
const coaxial=(a,b)=>a.x===b.x&&a.z===b.z;
const {abs,hypot}=Math;

function assertSpan(map,a,b){
  const data={workshopMap:map};
  const steps=Math.ceil(hypot(a.x-b.x,a.z-b.z)*3);
  let prev=altitude(a);
  for(let i=1;i<=steps;i++){
    const levels=decksAt(data,a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps);
    assert.ok(levels.length,a.name+" → "+b.name);
    const y=levels.reduce((v,w)=>abs(v-prev)<abs(w-prev)?v:w);
    assert.ok(abs(y-prev)<.65*map.width/320,a.name+" → "+b.name);
    prev=y;
  }
  assert.ok(abs(prev-altitude(b))<.035);
}

test("Three suspended galleries meet their upper mounts and both inclined walks survive export",()=>{
  for(const type of templates)for(const size of [240,320,500]){
    const m=makeMap(parent,"",type,size,"Вечер","roots");
    const [map]=projectMaps([validateMap(JSON.parse(JSON.stringify({...m,gmOnly:false})))]);
    const high=map.nodes.filter(top),low=map.nodes.filter(lowerDeck);
    assert.equal(low.length,3);
    for(const d of low){
      const mount=high.find(p=>coaxial(p,d));
      const sling=map.nodes.find(n=>n.kitId==="sky-sling"&&coaxial(n,d));
      const fixture=map.nodes.find(n=>n.inverted&&n.layerId===lowerLayer&&
        ["citadel-ribs","grav-halo","suspension-vault"].includes(n.kitId)&&coaxial(n,d));
      assert.ok(fixture&&fixture.y>d.y&&fixture.y<d.y+d.scale);
      assert.equal(sling.layerId,lowerLayer);
      assert.ok(sling.y<altitude(d)&&sling.y>altitude(d)-.2);
      const y=sling.y+24*sling.scaleY*sling.scale;
      assert.ok(y>mount.y&&y<altitude(mount));
      assert.ok(altitude(d)<Math.min(...high.map(altitude))-20*size/320);
      assert.ok(!map.nodes.some(n=>n.inverted&&coaxial(n,d)&&n.y>altitude(d)));
    }
    assertSpan(map,low[0],low[1]);assertSpan(map,low[1],low[2]);
    const terraces=map.nodes.filter(n=>n.layerId==="sky-berths"&&deckProfiles.has(n.kitId));
    for(const deck of terraces){
      const bridge=map.nodes.find(n=>n.layerId==="sky-berths"&&n.kitId.startsWith("bridge")&&
        n.name.endsWith(" — "+deck.name)&&hypot(n.x-deck.x,n.z-deck.z)<18*size/320);
      assert.ok(bridge);
      const start=high.find(s=>bridge.name==="Переход · "+s.name+" — "+deck.name);
      assert.ok(start);
      assertSpan(map,start,deck);
    }
  }
});

test("A hollow ring and a tapering crescent have continuous joints, separate exits and open voids",()=>{
  for(const type of templates)for(const size of [240,320,500]){
    const m=validateMap(makeMap(parent,"",type,size,"Серпы"));
    const main=m.nodes.filter(lowerDeck),nodes=m.nodes.filter(n=>n.layerId===lowerLayer);
    const map={...m,nodes};
    for(const [j,label,count] of [[0,"Кольцевая галерея",16],[2,"Серповидный балкон",11]]){
      const arc=nodes.filter(n=>n.name.startsWith(label+" · "));
      assert.equal(arc.length,count);
      for(const [i,n] of arc.entries()){
        if(i)assertSpan(map,arc[i-1],n);
        assert.ok(Math.max(abs(n.x),abs(n.z))<size*.49);
      }
      const exit=arc.find(n=>n.kitId.startsWith("road"));
      assert.ok(exit);
      assertSpan(map,main[j],exit);
      if(j===0){
        assertSpan(map,arc.at(-1),arc[0]);
        const x=(arc[0].x+arc[8].x)*.5,z=(arc[0].z+arc[8].z)*.5;
        assert.deepEqual(decksAt({workshopMap:map},x,z),[]);
      }else{
        assert.ok(arc[0].scaleZ<exit.scaleZ&&arc.at(-1).scaleZ<exit.scaleZ);
        const x=.74*arc[2].x+.26*main[j].x,z=.74*arc[2].z+.26*main[j].z;
        assert.deepEqual(decksAt({workshopMap:map},x,z),[]);
      }
    }
  }
});

test("Every district style retains the characteristic silhouettes within the document budget",()=>{
  const parents=new Map(COMMORRAGH_DATA.nodes.filter(n=>n.archetype!=="ilmaea_sun").map(n=>[districtStyle(n),n]));
  for(const n of parents.values())for(const type of templates){
    const m=validateMap(scenesForDistrict(makeMap(n,"",type,320,"Контуры")));
    assert.ok(m.nodes.length<MAP_LIMITS.nodes&&m.layers.length<MAP_LIMITS.layers);
    assert.ok(m.nodes.every(o=>!o.kitId||assets.has(o.kitId)));
    for(const id of ["blade-arch","grav-halo","suspension-vault","citadel-ribs"]){
      const part=m.nodes.find(o=>o.kitId===id&&o.layerId!==lowerLayer);
      assert.ok(part,id);
      if(id==="blade-arch"){
        const pad=m.nodes.find(o=>o.layerId==="sky-landing"&&top(o));
        assert.ok(abs(altitude(pad)-part.y)<.003);
      }else{
        const pad=m.nodes.find(o=>top(o)&&coaxial(o,part));
        assert.ok(part.inverted&&part.y>pad.y&&part.y<pad.y+pad.scale*pad.scaleY);
      }
    }
    const tower="sky-spire-"+({kabal:9,palace:7,coven:8,arena:7,fringe:6,docks:9,market:6,shadow:8,temple:7,scar:9}[m.style]);
    assert.equal(m.nodes.filter(o=>o.kitId===tower&&!o.inverted).length,1);
    assert.ok(m.hasTraffic&&fleet(m).length>0);
    assert.ok(m.routes.every(r=>r.loop&&r.points.length===48));
  }
});

test("The chasm has a fan of piers, a terraced market and moored skiffs",()=>{
  const m=makeMap(parent,"","sky-chasm",320,"Вечер");
  const arms=m.nodes.filter(o=>o.layerId==="sky-berths");
  const piers=arms.filter(o=>o.name.startsWith("Швартовочный пирс"));
  const decks=arms.filter(o=>deckProfiles.has(o.kitId));
  assert.equal(piers.length,3);
  assert.equal(new Set(piers.map(o=>o.rotationY)).size,3);
  assert.equal(new Set(decks.map(altitude)).size,3);
  assert.equal(arms.filter(o=>o.kitId.startsWith("skiff")).length,piers.length);
  const dock=m.nodes.find(o=>top(o)&&o.name==="Причал изгнанников");
  for(const pier of piers)assertSpan(m,dock,pier);
});
