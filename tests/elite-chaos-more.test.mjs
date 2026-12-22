import test from "node:test";
import assert from "node:assert/strict";
import { chaosRules as R } from "../module/elite/chaos-rules.mjs";
import { chaosState,chaosTestMods,chaosBeforeStats,chaosAttack,executionLimit,electro } from "../module/elite/chaos-passives.mjs";
import { runChaosAction } from "../module/elite/chaos.mjs";
import { chainShield,regenerateChaosShield,interceptChaosShield,coronaAP } from "../module/elite/chaos-shield.mjs";
import { corpseCost } from "../module/elite/chaos-machines.mjs";

function actor(...ids) {
  return {
    id:"a",isOwner:true,flags:{},items:ids.map(id=>({id,name:R[id],type:"talent",system:{}})),
    system:{characteristics:Object.fromEntries(["s","t","ws","ag","wp","per","int","fel"].map(k=>[k,{total:50,bonus:5}])),
      corruption:{value:50},energy:{value:3},cognition:{value:5},wounds:{value:15,max:20,critical:0},fate:{value:4,max:5},psyker:{rating:6,currentRating:4}},
    async update(patch) {
      for(const [path,value] of Object.entries(patch)){
        const keys=path.split(".");
        const last=keys.pop();
        let node=this;
        for(const k of keys)node=node[k]??={};
        node[last]=structuredClone(value);
      }
    }
  };
}
async function run(a,id,action,n) {
  const prior=globalThis.foundry;
  try {
    globalThis.foundry={applications:{api:{DialogV2:{prompt:async()=>n}}}};
    return await runChaosAction({actor:a,isEditable:true},a.items.find(i=>i.id===id),"chaos:"+action);
  }finally{globalThis.foundry=prior;}
}
function derived(a){
  const c={actor:a,system:a.system,items:a.items,traitCharBonus:{},traitCharValueBonus:{}};
  chaosBeforeStats(c);
  return c;
}

test("38r3 shield absorbs with W, bypasses, never spills, waits for full recovery",async()=>{
  const a=actor("shield","residual","alacrity","overwhelm");
  const q=()=>chainShield(chaosState(a));
  for(const flag of ["sanctified","distortionRating","ignoreDome","ignoreShield","unsoakable"])
    assert.equal(await interceptChaosShield(a,{rawDamage:40,[flag]:1}),null);
  const hits=await Promise.all([18,19,33,66].map(rawDamage=>interceptChaosShield(a,{rawDamage,penetration:2})));
  assert.deepEqual(hits.map(h=>h?.value??null),[9,0,null,null]);
  assert.equal(hits[1].woundsAfter,15);
  assert.equal(hits[1].netDamage,0);
  await regenerateChaosShield(a,[],-1);
  assert.equal(q().value,0);
  await regenerateChaosShield(a,[],3);
  assert.equal(q().value,6);
  await regenerateChaosShield(a,[],2);
  assert.equal(q().value,10);
  assert.equal(q().online,false);
  await run(a,"residual","absorb",9);
  assert.equal(q().value,18);
  assert.equal(q().online,true);
  await run(a,"alacrity","speed");
  assert.equal(q().value,14);
  assert.equal(await run(a,"overwhelm","drain",4),false);
  await regenerateChaosShield(a,[],0);
  assert.equal(await run(a,"overwhelm","drain",4),true);
  assert.equal(q().value,0);
  assert.equal(chaosState(a).read("overwhelm"),1);
});

test("37r1 + 37t1/2/4 independent AP, start hook idempotent and switching capped",async()=>{
  const a=actor("corona","channel","awakening","dragon","dragon","dragon");
  const prior=globalThis.game;
  try{
    globalThis.game={combat:{id:"fight",round:2,turn:1,started:true,turns:[{actorId:"b"},{actor:a}]}};
    const ap=()=>coronaAP(chaosState(a));
    assert.deepEqual(ap(),[1,1,1]);
    await Promise.all([regenerateChaosShield(a),regenerateChaosShield(a)]);
    assert.deepEqual(ap(),[2,2,2]);
    assert.equal(await run(a,"corona","cast0-4"),false);
    await run(a,"channel","sustain0",1);
    await run(a,"channel","sustain1",3);
    await run(a,"awakening","wake2");
    assert.deepEqual(ap(),[2,1,4]);
    assert.equal(await run(a,"awakening","wake0"),false);
    await run(a,"corona","switch2");
    assert.equal(await run(a,"corona","switch0"),false);
    assert.deepEqual(ap(),[2,1,1]);
    globalThis.game.combat.round++;
    await regenerateChaosShield(a);
    assert.deepEqual(ap(),[3,2,2]);
  }finally{globalThis.game=prior;}
});

test("23r2/5 + 23t3/6 common trophies, escalating properties, one kill",async()=>{
  assert.deepEqual([0,29,30,59,60,79,80].map(executionLimit),[1,1,2,2,3,3,4]);
  const a=actor("trophy","execution","triumph","final","prey","hunter");
  const pool=()=>a.flags["warhammer-dbc"].eliteEngines["Мастер Казней"].counters.trophies;
  assert.equal(await run(a,"trophy","claim",80),true);
  assert.equal(pool(),4);
  await run(a,"prey","mark");
  await run(a,"final","start",60);
  assert.equal(pool(),2);
  for(let n=0;n<4;n++){
    const p={isMelee:true,entries:[],fx:{},opts:{talentToggles:["chaos#final"],gripKey:"2р"}};
    chaosAttack(a,{},p);
    assert.deepEqual(p.entries.map(i=>i.rating),[9-n,5+n]);
    assert.equal(await run(a,"final","next"),n<3);
  }
  assert.equal(await run(a,"final","kill"),true);
  assert.equal(await run(a,"final","kill"),false);
  assert.equal(pool(),5);
  assert.equal(chaosTestMods(a,{skillKey:"command"})[0].dis,true);
  assert.equal(chaosTestMods(a,{skillKey:"commerce"}).length,0);
});

test("39r1/3 seals reduce T independently, Inf threshold and banishment",async()=>{
  const a=actor("seal","insorcism","levy");
  await run(a,"seal","bind",0);
  await run(a,"seal","bind",30);
  await run(a,"seal","bind",31);
  assert.equal(derived(a).traitCharValueBonus.t,-7);
  assert.equal(await run(a,"levy","invoke1"),false);
  await run(a,"insorcism","invoke1");
  assert.equal(a.system.wounds.value,15);
  await run(a,"levy","invoke2");
  assert.equal(a.system.wounds.value,12);
  await run(a,"insorcism","dismiss2");
  assert.equal(await run(a,"levy","invoke2"),false);
  await run(a,"seal","release1");
  assert.equal(derived(a).traitCharValueBonus.t,-4);
});

test("42r1/2 bare skin, Machine and Fleshmetal exceptions, alternate frame",async()=>{
  const a=actor("coils","flesh","march");
  await run(a,"coils","bare");
  await run(a,"march","march");
  assert.equal(derived(a).traitSpeedMod,6);
  assert.equal(chaosTestMods(a,{skillKey:"dodge"})[0].mod,6);
  a.items.push({type:"trait",name:"Machine (2)"});
  assert.equal(electro(chaosState(a)).enabled,false);
  a.items.push({type:"talent",name:"Fleshmetal"});
  assert.equal(electro(chaosState(a)).enabled,true);
  a.system.frameState={baseFrame:"factor"};
  assert.equal(electro(chaosState(a)).enabled,false);
  assert.equal(await run(a,"march","march"),false);
  assert.equal(a.system.cognition.value,4);
});

test("43r1/t3/4/6 corpse tables, wear before production, no overspending",async()=>{
  assert.deepEqual([1,3,4,6,7,10].map(r=>corpseCost(r)),[3,3,2,2,1,1]);
  assert.deepEqual([1,5,6,10].map(r=>corpseCost(r,true)),[2,2,1,1]);
  const a=actor("embrace","overclock","assembly");
  await run(a,"embrace","raise",35);
  await run(a,"overclock","horde");
  await run(a,"assembly","day");
  assert.equal(chaosState(a).read("assembly"),10);
  assert.equal(await run(a,"assembly","craft",11),false);
  assert.equal(await run(a,"assembly","craft",10),true);
});

test("32t2 healing and form share flesh, archmage and hypno costs stay separate",async()=>{
  const a=actor("eidolon","malleable","unlimited","innerEye","hypno","call","eight","mask");
  await run(a,"eidolon","gain",12);
  await run(a,"eidolon","heal",5);
  await run(a,"malleable","flesh",3);
  await run(a,"malleable","adds");
  assert.equal(derived(a).traitCharBonus.s,1);
  assert.equal(chaosState(a).read("eidolon"),4);
  await run(a,"unlimited","triple",5);
  await run(a,"unlimited","divide",7);
  await run(a,"innerEye","fix",4);
  await run(a,"innerEye","adjust",-21);
  await run(a,"hypno","record",4);
  await run(a,"call","edit");
  await run(a,"eight","late");
  const s=chaosState(a);
  assert.equal(s.read("powerResult")-1,3);
  assert.equal(s.read("eyeResult"),2);
  assert.equal(s.read("hypno"),1);
  assert.equal(a.system.fate.value,2);
  assert.equal(chaosTestMods(a,{skillKey:"techUse"})[0].mod,-30);
});

test("18t2 auto-pain excludes manual HP edits, absorbed hits and expired combat effects",async()=>{
  const { chaosAfterDamage,expireChaosEffects }=await import("../module/elite/chaos-cycle.mjs");
  const a=actor("agony","eidolon");
  a.system.fatigue={value:2};
  const hp={"system.wounds.value":14};
  chaosAfterDamage(a,hp,{});
  assert.equal(hp["system.fatigue.value"],undefined);
  const absorbed={system:{wounds:{value:15,critical:0}}};
  chaosAfterDamage(a,absorbed,{whAblativeHandled:true});
  assert.equal(absorbed.flags,undefined);
  chaosAfterDamage(a,hp,{whAblativeHandled:true});
  await a.update(hp);
  assert.equal(chaosState(a).agony,10);
  assert.equal(a.system.fatigue.value,1);
  await run(a,"eidolon","gain",5);
  await expireChaosEffects(a,{clock:{...chaosState(a).clock,time:5}});
  assert.equal(chaosState(a).agony,0);
  assert.equal(chaosState(a).read("eidolon"),5);
});

test("35r3 + 38t2/4 previews don't consume charges, clocks reset across battles",async()=>{
  const {chaosPsyFx,expireChaosEffects}=await import("../module/elite/chaos-cycle.mjs");
  const {chaosStamp}=await import("../module/elite/chaos-passives.mjs");
  const a=actor("staff","overwhelm","heartFire");
  const s=chaosState(a),stage=k=>chaosStamp(s.clock,k,1);
  a.flags["warhammer-dbc"]={chaosElite:{staff:stage(10),overwhelm:stage(1),heartFire:stage(3)}};
  for(let i=0;i<2;i++){
    const fx={notes:[],ePR:2,testMod:-5};
    chaosPsyFx(a,{},fx);
    assert.deepEqual([fx.chaosOverwhelm,fx.ePR,fx.testMod],[true,5,5]);
  }
  const clock={...s.clock,id:"c",turn:1,own:1,round:1,time:90};
  const fields=a.flags["warhammer-dbc"].chaosElite;
  Object.assign(fields.staff,chaosStamp(clock,15,"start"));
  assert.equal(fields.staff.expires,null);
  await expireChaosEffects(a,{clock});
  assert.equal(fields.staff.v,15);
  assert.equal(fields.heartFire,null);
  await expireChaosEffects(a,{clock:{...clock,round:2}});
  assert.equal(fields.staff,null);
});


test("21r2/3 dual profiles, fixed loyalty, stronger shields and fallen units",async()=>{
  const {rubricGolemSource,rubricDerived}=await import("../module/elite/chaos-golems.mjs");
  const owner={uuid:"Actor.master",name:"Rubric"};
  for(const term of [false,true]){
    const a=rubricGolemSource(owner,term,6);
    a.system.movement={run:12};
    a.system.conditions={};
    const s=chaosState(a);
    rubricDerived(s);
    assert.deepEqual([a.system.wounds.max,a.system.characteristics.ws.base,a.system.characteristics.s.base],term?[36,50,70]:[30,40,60]);
    assert.equal(a.system.movement.run,0);
    assert.equal(a.system.loyalty,30);
    assert.equal(a.system.psyForceField.rating,50);
    a.system.wounds.critical=1;
    a.system.psyForceField.rating=65;
    rubricDerived(s);
    assert.equal(a.system.psyForceField.rating,65);
    assert.ok(a.system.conditions.helpless);
  }
});

test("47r1 + 46t5/6 + 33r1 converter, orders, concord and discipline exclusions",async()=>{
  const {chaosPsyFx}=await import("../module/elite/chaos-cycle.mjs");
  const a=actor("converter","dominus","concord","conduit");
  a.system.energy.maxTotal=10;
  await regenerateChaosShield(a,[]);
  assert.equal(a.system.energy.value,4);
  await run(a,"dominus","order4");
  assert.equal(a.system.cognition.value,1);
  assert.equal(await run(a,"dominus","order2"),false);
  await run(a,"concord","link");
  assert.equal(chaosTestMods(a,{charKey:"t"}).length,0);
  assert.equal(chaosTestMods(a,{charKey:"wp"})[0].mod,1);
  for(const discipline of ["nurgle","biomancy","pyromancy"]){
    const fx={notes:[],ePR:2};
    chaosPsyFx(a,{system:{discipline}},fx);
    assert.equal(fx.ePR,discipline==="pyromancy"?2:3);
  }
});

test("52 split war sight, capped allocations, size and Sanctified cost",async()=>{
  const a=actor("seer","harder","splitVision","brothers","witchslayer");
  await run(a,"seer","see",3);
  await run(a,"harder","size",3);
  assert.equal(await run(a,"harder","size",3),false);
  await run(a,"brothers","joint");
  await run(a,"seer","Damage",5);
  assert.equal(await run(a,"seer","Hit",5),false);
  await run(a,"seer","Hit",4);
  await run(a,"witchslayer","start");
  const p={isMelee:true,entries:[],fx:{},opts:{talentToggles:["chaos#seer","chaos#witchslayer"]}};
  chaosAttack(a,{},p);
  assert.equal(p.fx.dmg,5);
  assert.equal(p.entries[0].key,"sanctified");
  assert.equal(chaosState(a).read("seerHit"),4);
  assert.equal(a.system.fate.value,3);
  assert.equal(await run(a,"seer","Damage",1),false);
});

test("55r1 + 55t9 divine armor, champion threshold and corruption",async()=>{
  const {chaosNaturalArmor}=await import("../module/elite/chaos-passives.mjs");
  const a=actor("divine","sin");
  await run(a,"sin","devour",5);
  assert.equal(await run(a,"sin","devour",10),false);
  assert.equal(await run(a,"sin","devour",11),true);
  assert.equal(chaosState(a).cor,7);
  const c={actor:a,system:a.system,items:a.items,traitCharBonus:{},traitCharValueBonus:{},traitArmorLoc:{body:0}};
  const ap=chaosNaturalArmor(c,0,3);
  chaosBeforeStats(c);
  assert.equal(ap.natArmourAP,8);
  assert.equal(c.traitArmorLoc.body,2);
});

test("56–59 disorder minima respect pack stage, never remove an existing higher severity",async()=>{
  const {protectDisorder}=await import("../module/elite/chaos-gaps.mjs");
  const a=actor("vengeful","p58s3","dream","p59s2","avarice");
  for(const [name,min] of [["Ненависть",3],["Психопатия",1],["Перфекционизм",-2],["прочее",-5]]){
    const i={name,type:"mentalDisorder",parent:a};
    const changes={system:{severity:-5}},flat={"system.severity":5};
    protectDisorder(i,changes);protectDisorder(i,flat);
    assert.equal(changes.system.severity,min);
    assert.equal(flat["system.severity"],5);
  }
});

test("57r3 shared stock and 24h timer, no stacking or interference with other layers",async()=>{
  const {expireChaosEffects}=await import("../module/elite/chaos-cycle.mjs");
  const a=actor("virus","p57s2"),b=actor();
  a.uuid="Actor.master";b.uuid="Actor.patient";
  a.flags["warhammer-dbc"]={eliteEngines:{"Мейстер":{stage:2}}};
  b.flags["warhammer-dbc"]={ablativeLayers:[{source:"other",value:2,max:2}]};
  const prior=globalThis.game;
  globalThis.game={user:{targets:new Set([{actor:b}])},time:{worldTime:12}};
  try{
    await run(a,"virus","inject");
    await run(a,"virus","inject");
    const layers=()=>b.flags["warhammer-dbc"].ablativeLayers;
    assert.deepEqual(layers().map(l=>l.value),[2,9]);
    const pool=a.flags["warhammer-dbc"].eliteEngines["Мейстер"].counters;
    assert.equal(pool.injections,7);
    assert.equal(pool.patients,1);
    globalThis.game.time.worldTime=12+86400;
    await expireChaosEffects(b);
    assert.deepEqual(layers().map(l=>l.value),[2]);
    assert.equal(chaosState(b).read("injection"),0);
  }finally{globalThis.game=prior;}
});
