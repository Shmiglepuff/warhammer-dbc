import test from "node:test";
import assert from "node:assert/strict";
import { DioramaCamera } from "../module/apps/sector/webway/diorama/diorama-camera.mjs";
import { COMMORRAGH_DATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";
import { workAction } from "../module/apps/sector/webway/workshop/commands.mjs";
import { makeMap } from "../module/apps/sector/webway/workshop/model.mjs";
import { lowerDeck, lowerLayer } from "../module/apps/sector/webway/workshop/gravity.mjs";
import { tierFrame, returnToCity } from "../module/apps/sector/webway/workshop/levels.mjs";
import { renderMap, down, up } from "../module/apps/sector/webway/workshop/session.mjs";
import { workshopRail } from "../module/apps/sector/webway/workshop/panel.mjs";
import { normalizeMap } from "../module/apps/sector/webway/workshop/data.mjs";

const parent=COMMORRAGH_DATA.nodes.find(n=>n.id==="corespur-black-heart");
function fixture(){
  const m=normalizeMap(makeMap(parent,"","sky-chasm",320,"Вечер"));
  const c=new DioramaCamera();
  c.resize(1360,800);
  const district={...parent,districtMaps:[m]};
  const st={atlasId:"test",dioramaCam:c,city:{district:parent.id,source:{nodes:[district]},returnView:{direct:true}}};
  const ctx={st,gm:true,redraw(){st.dioramaData=renderMap(st,district,true);},frame(){},returnCity(){}};
  const act=(name,id="")=>workAction(name,{dataset:{id}},ctx);
  const settle=()=>{for(let k=0;k<32;k++)c.step(.05);assert.equal(c.fly,null);};
  return {m,st,c,act,settle,ctx};
}

function samePose(c,pose){
  for(const [k,v] of Object.entries(c.pose()))assert.ok(Math.abs(v-pose[k])<1e-6,k);
}

test("A cutaway frames all three gallery decks at both viewport sizes and in plan",()=>{
  for(const type of ["chasm","crescent","fork","isles","helix"]){
    for(const size of [240,500]){
      const map=makeMap(parent,"","sky-"+type,size,"Вечер","roots");
      const nodes=map.nodes.filter(n=>n.layerId===lowerLayer);
      const decks=nodes.filter(lowerDeck);
      assert.equal(decks.length,3);
      for(const [width,height] of [[1500,1000],[1192,831]])for(const plan of [false,true]){
        const c=new DioramaCamera();c.setWorkshop(true);c.resize(width,height);c.setPlan(plan);
        c.jumpTo(tierFrame(c,nodes));
        for(const n of decks){
          const p=c.projectWorld(n.x,n.y+12*n.scale*n.scaleY,n.z);
          assert.ok(p.visible&&p.x>35&&p.x<width-35&&p.y>60&&p.y<height-40,type);
        }
      }
    }
  }
});

test("Each tier remembers its own 3D and top-down view. Reversing a flight starts at its current pose",async()=>{
  const {m,st,c,act,settle}=fixture();
  const original=JSON.stringify(m);
  await act("enter");settle();c.orbitByPixels(42,-3);
  const upper=c.pose();
  assert.match(workshopRail(st),/cc-w-tier/);
  await act("tier","lower");
  assert.ok(c.fly);c.step(.05);
  const midway=c.pose();
  await act("tier","upper");
  assert.deepEqual(c.fly.from,midway);
  settle();samePose(c,upper);
  await act("tier","lower");settle();
  assert.ok(st.dioramaData.nodes.every(n=>n.layerId===lowerLayer));
  assert.equal(st.dioramaData.nodes.filter(n=>n.showLabel&&lowerDeck(n)).length,3);
  c.panByPixels(19,5);
  const lower=c.pose();
  await act("plan");settle();c.panByPixels(71,-8);const plan=c.pose();
  assert.ok(c.plan);
  await act("tier","upper");settle();assert.ok(c.plan);
  await act("tier","lower");settle();samePose(c,plan);
  await act("plan");settle();samePose(c,lower);assert.ok(!c.plan);
  await act("tier","upper");settle();samePose(c,upper);
  assert.equal(JSON.stringify(m),original);
});

test("Direct visits recover the previous camera without writing a map and respect permission changes",async()=>{
  const {st,c,act,settle}=fixture();
  await act("enter");settle();
  await act("tier","lower");settle();c.orbitByPixels(42,8);
  const lower=c.pose();
  await act("back");assert.equal(st.city.workshop,null);
  await act("enter");settle();assert.ok(st.city.workshop.lower);samePose(c,lower);
  await act("back");
  st.asPlayer=true;
  await act("enter");settle();assert.ok(!st.city.workshop.lower);
  samePose(c,st.city.workshop.map.entryView);
});

test("A private gallery layer never produces a player control, and preview returns to the editor camera",async()=>{
  const {m,st,c,act,settle}=fixture();
  m.layers.find(l=>l.id===lowerLayer).gmOnly=true;
  await act("open",m.id);settle();c.orbitByPixels(16,-7);
  const edit=c.pose();
  assert.doesNotMatch(workshopRail(st),/cc-w-tier/);
  await act("preview");
  assert.doesNotMatch(workshopRail(st),/cc-w-tier/);
  await act("tier","lower");assert.ok(!st.city.workshop.lower);
  await act("plan");settle();
  await act("back");assert.ok(st.city.workshop.edit);assert.ok(!c.plan);
  samePose(c,edit);
});

test("Clicking a visible label focuses that gallery. Reduced motion skips every tier and return flight",async t=>{
  const before=globalThis.matchMedia;
  globalThis.matchMedia=()=>({matches:true});
  t.after(()=>{if(before)globalThis.matchMedia=before;else delete globalThis.matchMedia;});
  const {st,c,act,ctx}=fixture(),city=c.pose();
  await act("enter");assert.equal(c.fly,null);
  await act("tier","lower");assert.equal(c.fly,null);
  const place=st.dioramaData.nodes.find(lowerDeck);
  st.dioramaLabelBoxes=[{id:place.id,x1:9,x2:19,y1:23,y2:35}];
  const ev={button:0};
  assert.ok(down(st,ev,{},11,26));
  up(st,ev,st.drag,{},ctx.redraw);
  assert.equal(c.tx,place.x);assert.equal(c.fly,null);
  st.drag=null;
  await act("street");assert.equal(c.fly,null);assert.ok(!st.city.workshop.lower);
  await act("back");
  returnToCity(st,{pose:city,plan:false},parent);
  samePose(c,city);assert.equal(c.fly,null);
});

test("The flight back from a district resolves to the same city and plan poses",()=>{
  for(const plan of [true,false]){
    const {st,c,settle}=fixture();
    c.jumpTo({tx:24,ty:-6,tz:10,pitch:.42,yaw:.91,dist:154});
    const pose=c.pose();
    c.setWorkshop(true);c.jumpTo({dist:566});
    returnToCity(st,{pose,plan},parent);
    assert.ok(c.fly);settle();
    samePose(c,pose);
    assert.equal(c.plan,plan);assert.ok(!c.workshop);
  }
});
