import test from "node:test";
import assert from "node:assert/strict";
import { startProgramBatch } from "../module/apps/sector/webgl/shaders.mjs";
import { toggleSectorDrawer } from "../module/apps/sector-drawer.mjs";
import { D } from "../module/apps/sector/state-storage.mjs";
import { diffItemPatch } from "../module/seed/world-sync/match-diff.mjs";
import { freshPackRows, selectedPackDocs } from "../module/helpers/pack-cache.mjs";

function install(t, values) {
  for (const [k,v] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,k,old) : delete globalThis[k]);
  }
}

test("Sector: opening, repeated refresh and closing leave Foundry FPS under client control", t => {
  const writes = [], classes = new Set();
  const el = { classList: { toggle(key,on) { if (on) classes.add(key); else classes.delete(key); } },
    querySelector: () => ({}), querySelectorAll: () => [] };
  const makeTicker = cap => ({get maxFPS(){return cap;},set maxFPS(v){writes.push(v);}});
  const app = { ticker: makeTicker(60) };
  install(t,{
    canvas:{app}, game:{user:{isGM:false}, settings:{get(){return {}; }},actors:[]},
    document:{getElementById:()=>el, body:el, addEventListener(){}, querySelectorAll:()=>[]}
  });
  // Stop after the header, before creating any real WebGL contexts.
  const exit = new Error("end of fake header");
  el.querySelector = () => ({set textContent(v){throw exit;}});
  const errors = [];
  t.mock.method(console,"error",(...args)=>errors.push(args.at(-1)));
  for(const on of [true,true,false,true,false]){
    if (writes.length===0 && D.open) app.ticker=makeTicker(35);
    toggleSectorDrawer(on);
    assert.equal(classes.has("open"),on);
  }
  assert.deepEqual(errors,[exit,exit,exit,exit,exit]);
  assert.deepEqual(writes,[]);
});

function mockGL() {
  const calls = {compiled:0,linked:0,checks:0,locations:0,shaders:0,programs:0};
  const gl = {
    VERTEX_SHADER:1, FRAGMENT_SHADER:2, COMPILE_STATUS:3, LINK_STATUS:4,
    getExtension:()=>({COMPLETION_STATUS_KHR:5}),
    createShader:()=>({}), shaderSource(){}, compileShader(){calls.compiled++;},
    createProgram:()=>({}), attachShader(){}, linkProgram(){calls.linked++;},
    deleteProgram(){calls.programs++;},deleteShader(){calls.shaders++;},
    getProgramParameter(p,key){ if(key===5)return this.ready;calls.checks++;return !this.fail; },
    getShaderParameter(){return true;},getProgramInfoLog(){return "link error";},
    getUniformLocation(p,k){calls.locations++;return k;}
  };
  return {gl,calls};
}
const specs = [["one","vs","fs",["foo"]],["two","vs","fs",["bar"]]];

test("Sector: enqueue all shaders before polling, no blocking status or uniforms until ready", () => {
  const {gl,calls}=mockGL();
  const batch=startProgramBatch(gl,specs,true);
  assert.equal(batch.poll(),null);
  assert.equal(batch.poll(),null);
  assert.deepEqual(calls,{compiled:4,linked:2,checks:0,locations:0,shaders:0,programs:0});
  gl.ready=true;
  const ready=batch.poll();
  assert.equal(ready.one.u.foo,"foo");
  assert.equal(ready.two.u.bar,"bar");
  batch.cancel();
  assert.equal(calls.shaders,4);
  assert.equal(calls.programs,0);
});

test("Sector: synchronous fallback, cancelled warmup and shader failure release their resources", () => {
  const {gl,calls}=mockGL();
  const batch=startProgramBatch(gl,specs,true);
  batch.cancel();
  batch.cancel();
  assert.equal(calls.shaders,4);
  assert.equal(calls.programs,2);
  assert.equal(calls.checks,0);
  gl.getExtension=()=>null;
  gl.fail=true;
  assert.throws(()=>startProgramBatch(gl,specs,true).poll(),/link error/);
  assert.equal(calls.shaders,8);
  assert.equal(calls.programs,4);
  gl.fail=false;
  assert.ok(startProgramBatch(gl,specs,true).poll().one.prog);
});

test("World sync: preserve rig extras, skip no-ops and honor protected fields", () => {
  for (const type of ["gear","tool"]) {
    const item={type,id:"x",img:"worlds/custom.webp",system:{rig:{
      comfort:"normal",slots:[],magLocks:[],variant:"own",beltMounts:[1,2],backSlot:false
    }}};
    const canonical={img:item.img,system:{rig:{comfort:"normal",slots:[],magLocks:[],backSlot:false}}};
    assert.equal(diffItemPatch(item,canonical),null);
    canonical.system.rig.comfort="awkward";
    assert.deepEqual(diffItemPatch(item,canonical).upd,{_id:"x","system.rig.comfort":"awkward"});
    item.flags={"warhammer-dbc":{manualFields:["rig.comfort"]}};
    assert.equal(diffItemPatch(item,canonical),null);
  }
});

test("Book sorting requests current folder data and falls back on incomplete or unsupported responses",async t=>{
  install(t,{game:{user:{isGM:true}}});
  const row={name:"Entry",type:"gear",_id:"1",folder:"new",system:{book:"core"}};
  let reply=[row],full=0;
  const pack={collection:"test.pack",index:new Map([["1",{folder:"stale"}]]),
    documentClass:{database:{async get(cls,op,user){
      assert.equal(op.pack,"test.pack");
      assert.ok(op.index && op.indexFields.includes("folder"));
      assert.equal(user,game.user);
      if(!reply)throw Error("legacy");
      return reply;
    }}},
    async getDocuments(){full++;return [{id:"1",folder:{id:"fresh"}}];}
  };
  assert.equal((await freshPackRows(pack, ["system.book"]))[0].folder,"new");
  assert.equal(full,0);
  for(const bad of [[],[{...row,_id:"other"}],[{...row,folder:undefined}],null]){
    reply=bad;
    assert.equal((await freshPackRows(pack, ["system.book"]))[0].folder.id,"fresh");
  }
  assert.equal(full,4);
});

test("Seed kits: fetch only selected IDs, retain source order and retry on incomplete reads",async t=>{
  install(t,{game:{user:{isGM:true}}});
  const rows=["a","b","c"].map(_id=>({_id,name:_id,type:"weapon",folder:"f"}));
  const index=new Map(rows.map(r=>[r._id,r]));
  const docs=rows.map(r=>({...r,id:r._id,folder:{id:"f"}}));
  let incomplete=false,full=0;
  const pack={collection:"test.weapons",index,documentClass:{database:{get:async()=>rows}},
    async getDocuments(query){
      if(!query){full++;return docs;}
      assert.deepEqual(query._id__in,["a","c"]);
      return incomplete?[docs[2]]:[docs[2],docs[0]];
    }};
  const select=entries=>entries.filter(r=>r.name!=="b");
  assert.deepEqual(await selectedPackDocs(pack, select),[docs[0],docs[2]]);
  assert.deepEqual(await selectedPackDocs(pack, ()=>[]),[]);
  assert.equal(full,0);
  incomplete=true;
  assert.deepEqual(await selectedPackDocs(pack, select),docs);
  assert.equal(full,1);
  const old=pack.getDocuments;
  pack.getDocuments=async query=>{
    if(query)throw Error("unsupported query");
    return old();
  };
  assert.deepEqual(await selectedPackDocs(pack, select),docs);
  assert.equal(full,2);
});
