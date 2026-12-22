import test from "node:test";
import assert from "node:assert/strict";
import { chaosRules as R } from "../module/elite/chaos-rules.mjs";
import { chaosAttack,chaosAttackContext,chaosBeforeStats,chaosNaturalArmor,chaosNetDamage,chaosRule,chaosStamp,chaosState,chaosTestMods,readStamp } from "../module/elite/chaos-passives.mjs";
import { chaosTools,runChaosAction } from "../module/elite/chaos.mjs";

function actor(...keys){
  const items=keys.map(k=>({type:"talent",name:R[k],id:k,system:{}}));
  const ch=Object.fromEntries(["s","t","ws","ag","wp","int"].map(k=>[k,{total:50,bonus:5}]));
  return {
    items,isOwner:true,id:"hero",flags:{},
    system:{characteristics:ch,corruption:{value:50},psyker:{rating:6,currentRating:5},
      wounds:{value:20,max:20},fate:{value:3,max:5},fatigue:{value:3}},
    async update(changes){
      for(const [path,value] of Object.entries(changes)){
        let node=this;
        const parts=path.split(".");
        for(const k of parts.slice(0,-1))node=node[k]??={};
        node[parts.at(-1)]=structuredClone(value);
      }
    }
  };
}
const act=(a,id,k)=>runChaosAction({actor:a,isEditable:true},a.items.find(i=>i.id===id),"chaos:"+k);
const weapon=id=>({id,type:"weapon",system:{equipped:true,weaponClass:"melee",damageType:"rending"}});
const attack=(a,w,rest={})=>{
  const data={fx:{notes:[],pen:0,dmg:0},entries:[],isMelee:true,rofMode:"single",...rest};
  chaosAttack(a,w,data);
  return data;
};
const ctx=a=>({actor:a,system:a.system,items:a.items,traitCharBonus:{},traitCharValueBonus:{},traitArmourAll:0,traitWoundsBonus:0});

test("read-only tools, ambiguous names, deleted items and stale buttons",async()=>{
  const a=actor("plate");
  const i=a.items[0];
  assert.equal(chaosRule({type:"trait",name:"Pact Protection"}),null);
  assert.equal(chaosRule({type:"trait",name:"Возвышенные Латы"}),"plate");
  assert.equal(chaosTools(a,i,{edit:false}).actions.length,0);
  assert.equal(await act(a,"plate","gain"),false);
  a.isOwner=false;
  assert.equal(await act(a,"plate","on"),false);
  a.isOwner=true;
  const results=await Promise.all([act(a,"plate","on"),act(a,"plate","on")]);
  assert.equal(results.filter(Boolean).length,1);
  assert.equal(await act(a,"plate","on"),false);
  assert.equal(a.system.fate.value,2);
  const c=ctx(a);chaosBeforeStats(c);
  assert.equal(c.traitArmourAll,3);
  a.items.length=0;
  assert.equal(await runChaosAction({actor:a,isEditable:true},i,"chaos:off"),false);
  const empty=ctx(a);chaosBeforeStats(empty);
  assert.equal(empty.traitArmourAll,0);
});

test("round, combat, scene and timed buffs expire independently",()=>{
  const tc={id:"a",round:3,turn:5,own:2};
  const first=chaosStamp(tc,7,"start"),end=chaosStamp(tc,7,"end");
  const next={...tc,round:4,turn:2};
  assert.equal(readStamp(next,first),0);
  assert.equal(readStamp(next,end),7);
  assert.equal(readStamp({...next,turn:3},end),0);
  assert.equal(readStamp({...next,id:"b"},end),0);
  const outside={id:"",time:50,scene:"1"};
  const buff=chaosStamp(outside,1,3);
  assert.equal(readStamp({...outside,time:64},buff),1);
  assert.equal(readStamp({...outside,time:65},buff),0);
  assert.equal(readStamp({...outside,scene:"2"},buff),0);
  assert.equal(readStamp(next,chaosStamp(tc,3,"permanent")),3);
});

test("momentum excludes Unnatural A, doubles only for selected condition and grants damage only with both weapons",async()=>{
  const a=actor("momentum","beast","dimachaerus","flame");
  a.system.characteristics.ag.bonus=12;
  const w=weapon("1"),b=weapon("2");a.items.push(w,b);
  for(let i=0;i<6;i++)await act(a,"momentum","gain");
  assert.equal(chaosState(a).momentum,5);
  assert.deepEqual(chaosTestMods(a,{skillKey:"dodge"}).map(t=>[t.mod,t.auto]),[[25,true],[25,false]]);
  const res={hit:[],toggles:[],notes:[]};chaosAttackContext(a,w,{isMelee:true},res);
  assert.deepEqual(res.hit.map(t=>[t.mod,t.auto]),[[25,true],[25,false]]);
  await act(a,"flame","on");
  const p=attack(a,w,{entries:[{key:"primitive"}]});
  assert.equal(p.fx.dmg,8);assert.equal(p.fx.pen,3);assert.equal(p.entries.length,0);
  b.system.equipped=false;
  assert.equal(attack(a,w).fx.dmg,3);
  assert.equal(attack(a,w,{isMelee:false}).fx.dmg,0);
  await act(a,"flame","off");
  assert.equal(attack(a,w).fx.dmg,0);
});

test("Morituri checks worn AP, not toughness, shield or natural armor",()=>{
  const a=actor("death");
  a.system.absorption={noShield:{body:8,head:9},natural:{body:6,head:6},armorOnly:{body:15,head:16}};
  const damage=k=>chaosNetDamage(a,{netDamage:8,armorKey:k});
  assert.equal(damage("body"),3);
  assert.equal(damage("head"),8);
});

test("Agony + Runic Shot, integer rounding and single attack restrictions",async()=>{
  const a=actor("agony","rune","pierce","structural","destructor");
  for(let n=0;n<4;n++)await act(a,"agony","hurt");
  assert.equal(a.system.fatigue.value,0);
  assert.equal(chaosTestMods(a,{charKey:"bs"})[0].mod,30);
  await act(a,"destructor","on");
  const opts={aimTarget:{value:"head"},talentToggles:["chaos#rune","chaos#destructor"]};
  const single=attack(a,{}, {isMelee:false,opts});
  assert.equal(single.fx.dmg,10);assert.equal(single.fx.pen,5);
  opts.talentToggles.push("chaos#pierce");
  const double=attack(a,{}, {isMelee:false,opts});
  assert.equal(double.fx.dmg,15);assert.equal(double.fx.pen,8);
  assert.equal(attack(a,{}, {isMelee:false,opts,rofMode:"full"}).fx.dmg,0);
});

test("one pact state, no double Daemonic, form selection, shared thirst pool",async()=>{
  const a=actor("thirst","p56s1","p56s3","p56s4");
  a.flags["warhammer-dbc"]={eliteEngines:{"Вампир":{stage:4,counters:{thirst:3},toggles:{combatForm:true}}}};
  await act(a,"p56s3","extraag");
  await act(a,"p56s1","boosts");
  assert.equal(chaosState(a).vampire.saved.counters.thirst,2);
  const c=ctx(a);c.system.daemonicTb=3;
  const armor=chaosNaturalArmor(c,0,1);
  chaosBeforeStats(c);
  assert.deepEqual(c.traitCharValueBonus,{s:10,t:10,ag:20});
  assert.equal(c.traitCharBonus.s,1);assert.equal(c.traitCharBonus.t,0);
  assert.equal(armor.natArmourAP,3);
  await act(a,"p56s1","drops");
  const next=ctx(a);
  a.flags["warhammer-dbc"].eliteEngines["Вампир"].stage=1;
  chaosBeforeStats(next);
  assert.deepEqual(next.traitCharValueBonus,{});
  assert.equal(next.traitCharBonus.s,0);
});

test("cogitor uses normal Machine stacking and the heart exception",()=>{
  const a=actor("heart","p59s5"),c=ctx(a);
  assert.deepEqual(chaosNaturalArmor(c,6,0),{machineAP:6,natArmourAP:0});
  chaosBeforeStats(c);
  assert.equal(c.traitWoundsBonus,9);
  assert.equal(c.chaosDoubleCarry,true);
  assert.equal(c.system.implantImmuneBleeding,true);
  const hit=hitLocation=>chaosNetDamage(a,{netDamage:15,damageData:{warpSoak:true,hitLocation}});
  assert.equal(hit("Торс"),0);
  assert.equal(hit("Сердце"),15);
});

test("Vulture is a separate reserve, never added to fate",async()=>{
  const a=actor("rend","vulture");
  assert.equal(await act(a,"rend","reserve"),true);
  assert.equal(chaosState(a).read("vulture"),2);
  assert.equal(a.system.fate.value,3);
  assert.equal(await act(a,"rend","reserve"),false);
  await act(a,"rend","leave");await act(a,"vulture","feed");
  assert.equal(chaosState(a).read("vulture"),3);
});
