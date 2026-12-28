import test from "node:test";
import assert from "node:assert/strict";
import { NS } from "../module/constants/necrons/runtime.mjs";
import { preparePower,executePower,powers } from "../module/necrons/power-engine.mjs";
import { siphonContext,checkSiphon,refundSiphon } from "../module/necrons/field-siphon.mjs";
import { captureDraft,beginDraft,pendingDraft,resolveDraft } from "../module/necrons/chronicle.mjs";
import { loadCanonicalCatalog } from "../module/seed/world-sync/catalog.mjs";
import { resolveCanonicalItem,diffItemPatch } from "../module/seed/world-sync/match-diff.mjs";
import { toTechPowerDoc } from "../module/constants/necrons/power-doc.mjs";
import { ALL_CRYPTEK_POWERS,CRYPTEK_ANTITHETICS } from "../module/constants/necrons/arcana-powers.mjs";

async function update(data){
  for(const [k,value] of Object.entries(data)){
    const parts=k.split(".");
    let dest=this;
    for(const part of parts.slice(0,-1)){dest[part]??={};dest=dest[part];}
    const last=parts.at(-1);
    if(last.startsWith("-="))delete dest[last.slice(2)];
    else dest[last]=structuredClone(value);
  }
  return this;
}
function setup(){
  const user={isGM:true,id:"gm",targets:new Set()};
  const combat={started:true,id:"C",round:3,turn:0,update,combatants:[],
    getFlag(){return this.ref;},async setFlag(n,k,v){this.ref=v;},async unsetFlag(){delete this.ref;}};
  combat.combatants.get=id=>combat.combatants.find(v=>v.id===id);
  const docs=new Map();
  const pack={ownership:{PLAYER:"NONE",TRUSTED:"NONE"},documentName:"JournalEntry",collection:"world.dbc-timelines",getDocument:id=>docs.get(id)};
  globalThis.game={combat,user,users:{activeGM:user},combats:new Map([[combat.id,combat]]),messages:{contents:[]},ready:true,
    packs:new Map([[pack.collection,pack]]),actors:[],time:{worldTime:1}};
  globalThis.foundry={applications:{api:{DialogV2:{confirm:async()=>true}}},documents:{JournalEntry:{
    async create(d){
      const id="entry"+docs.size,doc={id,getFlag:(ns,k)=>d.flags[ns][k],delete:()=>docs.delete(id)};
      docs.set(id,doc);return doc;
    }
  }}};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async()=>{}};
  globalThis.CONFIG={statusEffects:[]};
  globalThis.Roll=class {constructor(f){this.f=f;}async evaluate(){return{total:this.f==="1d5"?3:17};}};
  const tokens=[];
  globalThis.canvas={tokens:{controlled:[],placeables:tokens},scene:{id:"scene",grid:{size:100,distance:1,units:"м"}}};
  function actor(name,x){
    const a={name,uuid:"Actor."+name,type:"character",isOwner:true,items:[],statuses:new Set(),
      flags:{[NS]:{cryptek:{nodalSpent:4}}},system:{wounds:{value:20},characteristics:{int:{bonus:5,total:45},wp:{total:30}}},
      getActiveTokens(){return tokens.filter(t=>t.actor===this);},update};
    a.items.get=id=>a.items.find(i=>i.id===id);
    const tok={actor:a,center:{x,y:50},document:{uuid:"Token."+name,isOwner:true,x,y:50,disposition:x===50?1:-1,elevation:0,update},visible:true};
    tokens.push(tok);game.actors.push(a);return a;
  }
  const a=actor("caster",50),t=actor("enemy",150);
  user.targets.add(tokens[1]);
  const power=powers.get("technomancy_22"),item=toTechPowerDoc(power);
  Object.assign(item,{uuid:"Actor.caster.Item.siphon",id:"siphon"});
  a.items.push(item);
  t.items.push({id:"field",type:"forcefield",system:{equipped:true,status:"active",currentRating:50}});
  const v={id:"one",isOwner:true,actor:a,token:tokens[0].document,initiative:31,update};
  combat.combatants.push(v,{...v,id:"two",initiative:15,token:{...v.token,uuid:"Token.other",x:500}});
  return {a,t,combat,item,docs,pack};
}
test("Сифон требует вражеское поле и реальный бой",async()=>{
  const {a,t,item,combat}=setup();
  t.items.length=0;
  await assert.rejects(preparePower(a,item,6),/активного поля/);
  game.messages.contents.push({id:"hit",flags:{[NS]:{shieldBlock:{combat:combat.id,round:3,target:t.uuid}}}});
  assert.equal((await preparePower(a,item,6)).siphon.block,"hit");
  combat.round++;
  assert.throws(()=>siphonContext(a,t),/активного поля/);
  assert.throws(()=>siphonContext(a,a),/противника/);
  combat.started=false;
  assert.throws(()=>siphonContext(a,t),/бой/);
});
test("Сифон не возвращает заряды при отмене или успешной защите", async()=>{
  const {a,item}=setup();
  const ctx=await preparePower(a,item,6);
  await executePower(a,item,ctx,1);
  assert.equal(a.flags[NS].cryptek.nodalSpent,4);
  assert.equal(a.flags[NS].siphonReceipts,undefined);
  foundry.applications.api.DialogV2.confirm=async()=>false;
  await assert.rejects(preparePower(a,item,6),/не подтверждено/);
});
test("Сифон возвращает 2, затем 0, затем 2 в новом раунде",async()=>{
  const {a,item,combat}=setup();
  for(const [round,expected] of [[3,4],[3,6],[4,6]]) {
    combat.round=round;
    const ctx=await preparePower(a,item,6);
    a.flags[NS].cryptek.nodalSpent+=2;
    await executePower(a,item,ctx,6);
    assert.equal(a.flags[NS].cryptek.nodalSpent,expected);
  }
});
test("Сифон блокирует двойное подтверждение и вторую цель, проверяет раунд и ведущего",async()=>{
  const {a,t,combat}=setup(),ctx=siphonContext(a,t);
  assert.deepEqual(await Promise.all([refundSiphon(a,t,ctx),refundSiphon(a,t,ctx)]),[2,0]);
  const other={...t,uuid:"Actor.next"};
  assert.equal(await refundSiphon(a,other,siphonContext(a,other)),0);
  combat.round++;
  assert.throws(()=>checkSiphon(a,t,ctx),/изменились/);
  game.user.isGM=false;
  assert.throws(()=>checkSiphon(a,t,ctx),/ведущему/);
});
test("Сохранение на бой и перезагрузка, два токена получают разные позиции, +15 даётся один раз",async()=>{
  const {a,combat,docs}=setup();
  const record=captureDraft(a,combat);
  assert.equal(record.actors.length,1);assert.equal(record.participants.length,2);
  await beginDraft(a);
  await assert.rejects(beginDraft(a),/изменился/);
  const first=pendingDraft();
  const fresh=await import("../module/necrons/chronicle.mjs?new-session");
  assert.equal(fresh.pendingDraft(),first);
  game.combat={...combat,id:"second",ref:null};
  assert.ok(!pendingDraft());await beginDraft(a);assert.notEqual(pendingDraft(),first);
  await resolveDraft(true);assert.equal(docs.size,1);
  game.combat=combat;
  a.system.wounds.value=1;
  for(const v of combat.combatants){v.token.x=950;v.initiative=-1;v.defeated=true;}
  await fresh.resolveDraft(false);
  assert.deepEqual(combat.combatants.map(v=>[v.token.x,v.initiative,v.defeated]),[[50,51,false],[500,35,false]]);
  assert.equal(a.system.wounds.value,20);
  assert.equal(a.flags[NS].aeternumEffects.filter(e=>e.key==="timeReplay").length,1);
  assert.equal(docs.size,0);assert.ok(!pendingDraft());
});
test("При потере участника откат останавливается до записи данных, черновик остаётся",async()=>{
  const {a,combat}=setup();await beginDraft(a);
  a.system.wounds.value=2;combat.combatants.pop();
  await assert.rejects(resolveDraft(false),/заменён/);
  assert.equal(a.system.wounds.value,2);assert.ok(pendingDraft());
});
test("Общедоступный компендиум не получает снимок",async()=>{
  const {a,pack,docs}=setup();pack.ownership.PLAYER="OBSERVER";
  await assert.rejects(beginDraft(a),/закрытый/);assert.equal(docs.size,0);
});
test("Сверка 198 сил сохраняет процессы, ручные цены и чужие одноимённые документы",async()=>{
  const cat=await loadCanonicalCatalog();
  const powers=[...ALL_CRYPTEK_POWERS,...CRYPTEK_ANTITHETICS];
  assert.equal(powers.length,198);
  for(const p of powers){
    const doc=toTechPowerDoc(p);
    doc.id="v";doc.system.sustained=true;doc.system.cost=99;doc.system.cognitionCost=99;
    doc.system.description="Отредактировано";doc.system.process=88;
    doc.flags={[NS]:{manualFields:["description"]}};
    const {canonical}=resolveCanonicalItem(doc,cat);
    const {upd}=diffItemPatch(doc,canonical);
    assert.equal(upd["system.process"],p.process||0);
    assert.ok(!("system.cost" in upd || "system.cognitionCost" in upd));
    doc.system.process=p.process||0;
    if(p.cost===0){
      doc.system.cost=doc.system.cognitionCost=1;
      const fix=diffItemPatch(doc,canonical);
      assert.equal(fix.upd["system.cost"],0);
      assert.equal(fix.upd["system.cognitionCost"],0);
    }
    assert.ok(!("system.sustained" in upd || "system.description" in upd));
    doc.flags[NS].manualFields.push("cost");
    assert.equal(diffItemPatch(doc,canonical),null);
    doc.flags[NS]={lockSync:true};
    assert.equal(diffItemPatch(doc,canonical),null);
    doc.system.book="custom";
    assert.notEqual(resolveCanonicalItem(doc,cat)?.canonical?.system.book,"necrons");
  }
});
