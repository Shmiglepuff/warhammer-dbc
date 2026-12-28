import test from "node:test";
import assert from "node:assert/strict";
import { project,recipes } from "../module/necrons/forge.mjs";
import { reserve,eventProfile,rechargeStep } from "../module/necrons/matrix-events.mjs";
import { pocketState,beforeUtility } from "../module/necrons/utilities.mjs";
import { fieldIds,describeZone } from "../module/necrons/fields.mjs";
import { modifier,defectCount,physicalHit,isDue } from "../module/constants/necrons/runtime.mjs";
import { plan } from "../module/constants/necrons/power-plans.mjs";
import { isMatrixOverloadRoll,lookupMatrixOverload } from "../module/constants/necrons/arcana.mjs";
import { targetDefence } from "../module/combat/void-watch.mjs";
const ns="warhammer-dbc";
test("Диверсия и суточный маяк переживают завершение боя",()=>{
  const entry={combat:"1",keepClock:true,seconds:86400};
  assert.equal(isDue(entry,{id:"1"},true,50),false);
  assert.equal(isDue(entry,null,false,86400),true);
});
test("Микрозвезда различает снаряды, пси и лучи",()=>{
  const d={attackerUuid:"x",damageType:"impact"};
  assert.equal(physicalHit(d),true);
  for(const key of ["beam","unsoakable","fromPsy","force","warpWeapon","spray"])assert.equal(physicalHit({...d,[key]:true}),false);
  assert.equal(physicalHit({...d,damageType:"energy"}),false);
});
test("Пробой ослабляет броню только одной проекции",()=>{
  const ship={flags:{[ns]:{aeternumEffects:[{key:"arc.prow",mods:{"arc.prow":-3}}]}},system:{derived:{chars:{armour:12}}}};
  assert.equal(targetDefence(ship,"prow").armour,9);
  assert.equal(targetDefence(ship,"side").armour,12);
});
const actor=(rows=[])=>({type:"character",uuid:"A",isOwner:true,name:"Криптек",
  system:{race:"necron",characteristics:{int:{bonus:6}},skills:{techUse:{total:65}},groupSkills:{trade:[{specialty:"Некродермис",total:60}],scholasticLore:[{specialty:"Cryptek Arts",total:50}]}},
  items:[],flags:{[ns]:{aeternumEffects:rows,necron:{livingMetal:100},cryptek:{cr:5,workshopRank:4}}},
  getFlag(scope,key){return this.flags[scope][key];}});

test("Восстановление за десять минут с остатком времени",()=>{
  assert.deepEqual(rechargeStep(14,3,599),{count:0,spent:14});
  assert.deepEqual(rechargeStep(14,3,1450),{count:2,spent:2});
  assert.deepEqual(rechargeStep(14,3,600,true),{count:1,spent:0});
  assert.equal(rechargeStep(2,6,600).spent,0);
});
test("Временная перегрузка буфера учитывается у каждого поддерживаемого процесса",()=>{
  const a=actor();
  a.items=[true,false,true].map((s,i)=>({type:"techPower",system:{process:i+1,sustained:s},flags:{[ns]:{excess:i<2}}}));
  assert.equal(reserve(a),5);
});
for(const col of ["minor","high","paradox"])for(let i=1;i<=9;i+=2)test("Перегрузка · "+col+" · "+i,()=>{
  const row=lookupMatrixOverload(i,col);
  assert.equal(row.tierKey,col);assert.equal(row.roll,i);
  assert.ok(row.name);
  assert.deepEqual(eventProfile(row.tierKey,row.roll,5),eventProfile(col,i+1,5));
  assert.ok(Object.keys(eventProfile(col,i,5)).length>0);
});
for(const id of fieldIds)test("Для зоны задан действующий радиус и профиль · "+id,()=>{
  const base=plan(id,6,9,7);
  assert.ok(base.area>0);
  assert.ok(describeZone(id,6,9,false,base,actor(),true).mods);
});
test("ПР в пересекающихся куполах и защита союзников",()=>{
  const a=actor([-2,-3,-6].map(pr=>({mods:{pr}})));
  assert.equal(modifier(a,"pr"),-6);
  a.flags[ns].aeternumEffects.pop();assert.equal(modifier(a,"pr"),-3);
  assert.equal(describeZone("noctilith_1",6,9,true,{},a,true).mods.antiPsyTest,15);
});
test("Хранилище считает массу всей стопки и не расходует родной груз",()=>{
  const a=actor();
  a.items=[true,false].map(stowed=>({type:"gear",flags:{[ns]:{stowed}},system:{quantity:3,weight:4}}));
  assert.equal(pocketState(a).used,12);assert.equal(pocketState(a).count,1);
  assert.throws(()=>beforeUtility(a,{id:"general_22"},6,{},null),/глифа/);
});
test("Дефекты влияют только при ношении",()=>{
  const a=actor();a.items=[true,false].map(equipped=>({system:{equipped},flags:{[ns]:{defects:[1,2,2,3,4]}}}));
  assert.equal(defectCount(a,2),2);
  assert.equal(modifier(a,"skill.stealth"),-10);
  assert.equal(isMatrixOverloadRoll(91,{cr:2}),false);
  assert.equal(isMatrixOverloadRoll(91,{cr:2,defect:5}),"minor");
  assert.equal(isMatrixOverloadRoll(86,{cr:6,defect:5}),"paradox");
});
test("Улучшение и починка сохраняют проект и не требуют нового синтеза",()=>{
  const a=actor(),o={kind:"synth",index:0,quality:1};
  const normal=project(a,o);
  a.items=[{id:"X",type:"gear",system:{quantity:1,quality:"poor"},flags:{[ns]:{forgeKey:"synth-0-0-1",artisan:a.uuid,defects:[1,2]}}}];
  a.flags[ns].forge={made:7};
  const up=project(a,{...o,product:"X"});
  assert.equal(up.threshold,normal.threshold-20);assert.equal(up.q,1);
  assert.equal(up.lm,Math.ceil(normal.lm/2));
  assert.equal(up.goal,Math.ceil(recipes.synth[0].bank*.75/2));
  assert.equal(up.product,a.items[0]);
  const repair=project(a,{...o,product:"X",repair:true});
  assert.equal(repair.goal,15);assert.equal(repair.lm,2);assert.equal(repair.q,0);
  a.items[0].system.quantity=3;assert.throws(()=>project(a,{...o,product:"X"}));
});
test("Prototyping, Locum и Hecatoncheires не дают сократить смену ниже 2 часов",()=>{
  const a=actor();
  a.items=["Prototyping","Locum","Hecatoncheires"].map(name=>({name}));
  const p=project(a,{kind:"synth",index:0,quality:2,arms:8,locum:true});
  assert.equal(p.hours,2);assert.equal(p.tests,2);
  assert.equal(p.goal,Math.ceil(recipes.synth[0].bank*.75*2));
});
