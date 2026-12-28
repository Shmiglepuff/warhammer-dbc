import { knows,corrodedHit,consumeEcho,freeStep } from "../module/necrons/passives.mjs";
import { nextModifier,redirect } from "../module/necrons/reactions.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { findPower,opposition,plan,powers,reach } from "../module/constants/necrons/power-plans.mjs";
import { applyIncoming,modifier,isDue,timing,mergeRows,statusOverlay } from "../module/constants/necrons/runtime.mjs";
import { project,shiftResult,recipes } from "../module/necrons/forge.mjs";
import { stellarPlan,starNames } from "../module/necrons/realm.mjs";
const ns="warhammer-dbc";
const actor=(rows=[])=>({type:"character",uuid:"A",isOwner:true,name:"Криптек",
  system:{race:"necron",characteristics:{int:{bonus:6}},skills:{techUse:{total:65}},groupSkills:{trade:[{specialty:"Некродермис",total:60}],scholasticLore:[{specialty:"Cryptek Arts",total:50}]}},
  items:[],flags:{[ns]:{aeternumEffects:rows,necron:{livingMetal:100},cryptek:{cr:5,workshopRank:4}}},
  getFlag(scope,key){return this.flags[scope][key];}});
function dynamic(rows){
  const a=actor(rows);
  a.update=async changes=>{a.flags[ns].aeternumEffects=changes["flags."+ns+".aeternumEffects"];};
  return a;
}
test("−15 только на одну проверку, в том числе при двойном щелчке",async()=>{
  const a=dynamic([{key:"psychomancy_7",mods:{next:-15}},{key:"armor",mods:{armor:4}}]);
  assert.deepEqual(await Promise.all([nextModifier(a),nextModifier(a)]),[-15,0]);
  assert.equal(modifier(a,"armor"),4);
});
test("Эхо привязано к нужному противнику",async()=>{
  const a=dynamic([{key:"echo",against:"B"}]);
  assert.equal(await consumeEcho(a,[{actor:{uuid:"C"}}]),false);
  assert.equal(await consumeEcho(a,[{actor:{uuid:"B"}}]),true);
  assert.equal(await consumeEcho(a,[{actor:{uuid:"B"}}]),false);
});
test("Фазовый шаг бесплатен один раз при наличии аксиомы",async()=>{
  const a=actor(),item={name:powers.get("geomancy_13").fullName};
  assert.equal(await freeStep(a,item),false);
  a.items.push({type:"techPower",name:powers.get("geomancy_17").fullName});
  assert.equal(await freeStep(a,item),true);
  a.flags[ns].aeternumEffects.push({key:"freeStep"});
  assert.equal(await freeStep(a,item),false);
});
test("Усталость сплава требует метку и изученную аксиому",()=>{
  const a=actor(),t=actor([{key:"sabotage"}]),d={rawDamage:8,penetration:2,basePenetration:2};
  assert.equal(corrodedHit(a,t,d),d);
  a.items.push({type:"techPower",name:powers.get("technomancy_9").fullName});
  assert.ok(knows(a,"technomancy_9"));
  assert.equal(corrodedHit(a,actor(),d),d);
  assert.deepEqual(corrodedHit(a,t,d),{rawDamage:11,penetration:5,basePenetration:5});
  assert.equal(d.rawDamage,8);
});
test("Портал не отражает Blast, ближнюю, луч, повторное отражение и психосилу",async()=>{
  const a=actor([{key:"geomancy_21",mods:{mirror:1}}]);
  for(const key of ["reflected","blast","isMelee","beam","fromPsy","unsoakable"])
    assert.equal(await redirect(a,{rawDamage:13,[key]:true}),undefined);
});
test("Фазирование пропускает искажение и трансмерный удар",async()=>{
  const a=actor([{key:"geomancy_14",mods:{evade:1}}]);
  for(const key of ["hasDistortion","transdimensional","blast","fromPsy","unsoakable"])
    assert.equal(await redirect(a,{rawDamage:13,[key]:true}),undefined);
});
test("198 уникальных сил и 9 аксиом",()=>{
  assert.equal(powers.size,198);
  assert.equal([...powers.values()].filter(p=>plan(p.id,5,6,3).passive).length,9);
});
for(const p of powers.values()) test("Профиль "+p.id+" · "+p.name,()=>{
  assert.equal(findPower({name:p.fullName}).id,p.id);
  for (const c of [p.cr,6])for(const alt of [false,true])for(const d of [1,3,5]){
    const s=plan(p.id,c,6,d,alt);
    assert.ok(Object.keys(s).length);
    if(s.dmg){
      assert.match(s.dmg[0],/^\d+d10\+\d+$/);assert.ok(Number.isFinite(s.dmg[1]));
    }
    if(s.mods)assert.ok(Object.values(s.mods).every(n=>Number.isFinite(n)));
    const o=opposition(p,c,6);
    if(p.test.includes(" vs "))assert.ok(o&&Number.isFinite(o.mod));
    if(s.area)assert.ok(s.area>0);
  }
});
test("Дальность, встречная проверка и каскадные пороги",()=>{
 assert.equal(reach(powers.get("general_1"),3),300);
 assert.equal(reach(powers.get("general_19"),2),15);
 assert.equal(opposition(powers.get("chronomancy_7"),4,6).mod,-12);
 assert.equal(plan("technomancy_1",4,6,3).limit,1);
 assert.equal(plan("technomancy_1",4,6,4).limit,2);
 assert.equal(plan("plasmancy_7",4,6,5,true).dmg[0],"4d10+10");
 assert.equal(plan("plasmancy_24",6,7,3).dmg[0],"5d10+25");
 assert.equal(plan("technomancy_3",6,7,3).mods.armor,4);
 assert.equal(plan("technomancy_3",6,7,3,true).mods.deflect,3);
 assert.equal(plan("general_16",4,6,3).mods.damp,14);
 assert.equal(plan("general_16",4,6,4).mods.damp,18);
});
test("Окончание в нужный ход и в нужном бою",()=>{
 const e=timing(2,{id:"A",started:true,round:4,turn:2});
 assert.ok(!isDue(e,{id:"A",round:6,turn:1}));
 assert.ok(isDue(e,{id:"A",round:6,turn:2}));
 assert.ok(!isDue(e,{id:"B",round:10,turn:3},true));
 assert.ok(!isDue({...e,permanent:true},{id:"A"},true));
 assert.ok(isDue(e,{id:"A"},true));
 assert.ok(isDue(timing(2,null,12),null,false,22));
});
test("Повторная активация не удваивает бонус и не затирает другой статус",()=>{
 const a=actor(mergeRows([{key:"ward",mods:{armor:2}},{key:"stun",status:["stunned"]}],{key:"ward",mods:{armor:4}}));
 assert.equal(modifier(a,"armor"),4);
 const s={conditions:{stunned:false,burning:true}};
 statusOverlay(a,s);assert.deepEqual(s.conditions,{stunned:true,burning:true});
});
test("Фазовое демпфирование и отражатель не перехватывают Варп",()=>{
 const a=actor([{mods:{damp:14,deflect:3}}]);
 const d={rawDamage:30,penetration:8,felling:2};
 const result=applyIncoming(a,d);
 assert.equal(result.rawDamage,16);assert.equal(result.penetration,5);assert.equal(result.felling,0);
 assert.equal(applyIncoming(a,{...d,fromPsy:true}).rawDamage,30);assert.equal(d.rawDamage,30);
});
test("Синтез и конструкторы, стр. 185–193",()=>{
 const a=actor();
 const p=project(a,{kind:"synth",index:0,line:2});
 assert.deepEqual([p.threshold,p.goal,p.lm,p.batch,p.hours],[85,8,6,3,3]);
 assert.equal(shiftResult(p,5).done,true);
 const q=project(a,{kind:"base",index:0,modules:[2]});
 assert.equal(q.lm,9);assert.equal(q.goal,42);
 assert.throws(()=>project(a,{kind:"base",index:0,modules:[1,2]}));
 assert.equal(recipes.implant.length,68);
 a.flags[ns].forge={made:7};assert.throws(()=>project(a,{kind:"synth",index:0}));
});
test("Смена, монотонность, провал, безопасность и дефект",()=>{
 const a=actor(),o={kind:"synth",index:0};
 const first=project(a,o);
 a.flags[ns].forge={last:first.key,jobs:[{key:first.key,progress:6}]};
 const p=project(a,o);
 assert.equal(p.threshold,first.threshold-30);
 assert.equal(shiftResult(p,72).progress,6);
 assert.equal(shiftResult(p,100).progress,0);
 assert.equal(shiftResult(p,100,true).progress,6);
 assert.equal(shiftResult(p,100,false,3).progress,6);
});
test("Все 24 силы Осколков. Три масштаба общих сил",()=>{
 assert.equal(starNames.length,24);
 for(let id=0;id<24;id++)for(let q=0;q<3;q++)assert.ok(stellarPlan(id,q).range>0);
 assert.deepEqual(stellarPlan(0,0).dmg.slice(0,2),["3d10+8",10]);
 assert.deepEqual(stellarPlan(0,2).dmg.slice(0,2),["5d10+16",16]);
 assert.equal(stellarPlan(1,2).limit,4);
 assert.equal(stellarPlan(2,1).half[1],-20);
 assert.equal(stellarPlan(23,1).mods.attack,15);
});
