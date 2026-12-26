import test from "node:test";
import assert from "node:assert/strict";
import { COMMORRAGH_DATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { districtView } from "../module/apps/sector/webway/commorragh/district.mjs";
import { makeMap, piece, assets } from "../module/apps/sector/webway/workshop/model.mjs";
import { validateMap, projectMaps, MAP_LIMITS } from "../module/apps/sector/webway/workshop/data.mjs";
import { scenesForDistrict } from "../module/apps/sector/webway/workshop/set-dressing.mjs";
import { skylinePlan, skylineTemplates } from "../module/apps/sector/webway/workshop/skyline-plan.mjs";
import { arrivalDeck, deckProfiles } from "../module/apps/sector/webway/workshop/gravity.mjs";
import { deckY, decksAt } from "../module/apps/sector/webway/workshop/walking.mjs";
import { flyEntrance } from "../module/apps/sector/webway/workshop/navigation.mjs";
import { pickWorkshop, workshopMatrix } from "../module/apps/sector/webway/workshop/viewport.mjs";
import { hitPlatform } from "../module/apps/sector/webway/workshop/platform-placement.mjs";
import { placeY } from "../module/apps/sector/webway/workshop/terrain.mjs";

const parent=COMMORRAGH_DATA.nodes.find(n=>n.id==="corespur-black-heart");
const shape=n=>[n.kitId,n.x,n.y,n.z,n.rotationY,n.tiltZ,n.scale,n.scaleX,n.scaleY,n.scaleZ];
// The street graph indexes the primary platforms. Terraces and underslung
// decks have their own inclined spans covered in commorragh-gallery.test.mjs.
const rafts=m=>m.nodes.filter(n=>deckProfiles.has(n.kitId)&&["sky-landing","layer0"].includes(n.layerId));
const root=n=>n.inverted&&n.kitId.startsWith("sky-spire");
const types=skylineTemplates.slice(1).map(([id])=>id);
const {abs,cos,sin,hypot}=Math;

test("The district graph varies with the parent but preserves all seven scene slots",()=>{
  const layouts=new Set();
  for(const n of COMMORRAGH_DATA.nodes){
    if(n.archetype==="ilmaea_sun")continue;
    const source=districtView(n,true);
    const pos=d=>d.nodes.map(p=>[p.id,p.x,p.y,p.z]);
    layouts.add(JSON.stringify(pos(source)));
    assert.deepEqual(pos(source),pos(districtView(n,false)));
    assert.equal(source.nodes[0].id,"site-0");
    assert.equal(source.links.length,9);
    const sky=validateMap(scenesForDistrict(makeMap(n,"","sky-auto",320,n.id)));
    assert.ok(sky.nodes.some(v=>!v.kitId&&v.name===n.name));
    assert.ok(sky.nodes.every(v=>!v.kitId||assets.has(v.kitId)));
    assert.ok(sky.nodes.length<MAP_LIMITS.nodes);
  }
  assert.ok(layouts.size>6);
});

test("Seed and support mode preserve the same street plan and the five layouts remain distinct",()=>{
  const seen=new Set(),fixed=new Set();
  for(const type of types){
    const build=mode=>makeMap(parent,"",type,320,"Провал",mode);
    const m=build("roots"),other=build("floating");
    assert.deepEqual(m.nodes.filter(n=>!root(n)).map(shape),other.nodes.map(shape));
    assert.equal(m.nodes.filter(root).length,rafts(m).length);
    assert.deepEqual(m.nodes.map(shape),build("roots").nodes.map(shape));
    assert.notDeepEqual(rafts(m).map(shape),rafts(makeMap(parent,"",type,320,"Другое")).map(shape));
    fixed.add(JSON.stringify(rafts(m).map(shape)));
    for(let i=0;i<60;i++){
      const {sites,edges}=skylinePlan(type,"kabal",i);
      seen.add(skylinePlan("sky-auto","kabal",i).layout);
      const reached=new Set([0]);
      for(let j=0;j<sites.length;j++)for(const [a,b] of edges){
        if(reached.has(a))reached.add(b);
        if(reached.has(b))reached.add(a);
      }
      assert.equal(reached.size,sites.length);
      for(const a of sites){
        assert.ok(a.r>=10&&Math.max(abs(a.x),abs(a.z))+a.r<=160);
        for(const b of sites)if(a!==b)assert.ok(hypot(a.x-b.x,a.z-b.z)>a.r+b.r+8);
      }
    }
  }
  assert.equal(fixed.size,5);
  assert.deepEqual(seen,new Set(types));
});

test("Every bridge remains continuous after serialization, including the inclined abutments",()=>{
  for(const type of types)for(const size of [240,320,500]){
    const seed="Мост "+size;
    const map=validateMap(JSON.parse(JSON.stringify(scenesForDistrict(makeMap(parent,"",type,size,seed)))));
    const d={workshopMap:map},pads=rafts(map);
    const plan=skylinePlan(type,map.style,seed);
    assert.equal(pads.length,plan.sites.length);
    for(const [i,j] of plan.edges){
      const a=pads[i],b=pads[j];
      const count=Math.ceil(hypot(a.x-b.x,a.z-b.z)*5);
      let h=deckY(a,a.x,a.z);
      for(let s=1;s<=count;s++){
        const x=a.x+(b.x-a.x)*s/count,z=a.z+(b.z-a.z)*s/count;
        const levels=decksAt(d,x,z);
        assert.ok(levels.length,[type,i,j,x,z].join(" "));
        const y=levels.reduce((l,r)=>abs(l-h)<abs(r-h)?l:r);
        assert.ok(abs(y-h)<.63*size/320,[type,i,j,x,z,y,h].join(" "));
        h=y;
      }
      assert.ok(abs(h-deckY(b,b.x,b.z))<.05);
    }
    const deck=arrivalDeck(pads),floor=deckY(deck,deck.x,deck.z);
    const [guest]=projectMaps([{...map,gmOnly:false}]);
    let pose;
    flyEntrance({dioramaCam:{jumpTo:p=>pose=p},dioramaData:{nodes:guest.nodes,workshopMap:guest}},{street:true,immediate:true});
    assert.ok(abs(pose.ty-floor-1.85)<.001);
    assert.ok(abs(pose.tx+2*sin(pose.yaw)-deck.x)<.001);
    assert.ok(abs(pose.tz+2*cos(pose.yaw)-deck.z)<.001);
    for(const n of map.nodes.filter(n=>n.layerId.startsWith("district-stage-"))){
      assert.ok(deckY(deck,n.x,n.z)!=null,n.name);
    }
  }
});

test("Pointing, walking and placement respect the polygon including banked and hidden decks",()=>{
  for(const kit of deckProfiles.keys()){
    const n=piece(kit,"pad",0,8,0);
    const w={map:{nodes:[n],base:"void",layers:[{id:"pad",visible:true}]},grounded:true,plane:1,asset:"lamp"};
    const cam={rayDir:()=>[0,-1,0],eye:[15.9,100,15.9]};
    assert.equal(deckY(n,15.9,15.9),null);
    assert.equal(pickWorkshop(cam,w.map,0,0),"");
    assert.equal(hitPlatform(w,cam,0,0),null);
    assert.equal(placeY(w,0,0),21);
    n.rotationY=.72;n.tiltX=21;n.tiltZ=-9;n.scaleX=.67;n.scaleY=1.5;
    const m=workshopMatrix(n,new Float64Array(16));
    const x=m[12]+12*m[4],y=m[13]+12*m[5],z=m[14]+12*m[6];
    cam.eye=[x,100,z];
    assert.equal(pickWorkshop(cam,w.map,0,0),n.id);
    assert.ok(abs(deckY(n,x,z)-y)<1e-5);
    assert.ok(abs(placeY(w,x,z)-y-1)<.001);
    assert.ok(hitPlatform(w,cam,0,0));
    w.map.layers[0].visible=false;
    assert.equal(placeY(w,x,z),1);
    assert.equal(hitPlatform(w,cam,0,0),null);
  }
});
