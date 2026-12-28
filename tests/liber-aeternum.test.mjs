import test from "node:test";
import assert from "node:assert/strict";
import { gauss, readNecronHit, fieldRating, scar, erosion, extraDice } from "../module/necrons/hit.mjs";
import { shardState, advanceSeal } from "../module/necrons/shard.mjs";
import { planForge, generateWorld } from "../module/necrons/campaign.mjs";
import { TABLES } from "../module/constants/necrons/campaign.mjs";
import { rollQuantumShell } from "../module/combat/damage/shield-roll.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";
import { parseDamageButtonDataset } from "../module/automation/combat/chat-actions/card-parser.mjs";
import { patch920 } from "../module/seed/libraries/necrons.mjs";
import { CANOPTEK_FORGE_CHASSIS as bases, CANOPTEK_FORGE_MODULES as mods } from "../module/constants/necrons/arcana.mjs";
import { computeAimBonus, computeTargetAttackModifiers } from "../module/combat/target-modifiers.mjs";
import { ORIGINAL } from "../module/constants/necrons/v920.mjs";
import { NECRO_IMPLANTS } from "../module/constants/necro-implants.mjs";
test("Гл. VI: 15 прежних узлов обновляются при входе и повторной сверке. Ручные поля сохраняются", () => {
  const prior = NECRO_IMPLANTS.filter(i=>ORIGINAL[i.name]);
  assert.equal(prior.length, 15);
  for (const want of prior) for (const book of ["noctis","necrons"]) {
    const original=ORIGINAL[want.name];
    const doc={...want,system:{...want.system, ...original, book}};
    const patch=patch920(doc,want,original);
    assert.equal(patch["system.description"],want.system.description);
    assert.equal(patch["system.effect"],want.system.effect);
    if(want.name.includes("Tesseract Anchor")) assert.equal(patch["system.availability"],3);
    doc.system.effect="Иное правило кампании";
    assert.equal(patch920(doc,want,original)["system.effect"],undefined);
    assert.deepEqual(patch920(want,want,original),{});
  }
});
test("149, 163: full lock neutralises speed, prism is a separate penalty and never applies to melee",()=>{
  const wp={quantumLock:true,quantumLockRating:1};
  const a={type:"character",system:{nimble:{value:10},holoField:true,cloneField:{bonus:5}},
    items:[{type:"forcefield",name:"Призматический Преломлятель",system:{equipped:true,status:"active"}}]};
  const mods=aiming=>computeTargetAttackModifiers(a,{wp,aiming});
  assert.equal(mods("half").totalMod,-55);
  assert.equal(mods("full").totalMod,-30);
  assert.equal(computeTargetAttackModifiers(a,{wp,isMelee:true}).prism,false);
  a.items[0].system.equipped=false;
  wp.quantumLockRating=2;
  assert.equal(mods("full").totalMod,0);
});
import { NECRON_SHIP_COMPONENTS } from "../module/constants/necrons/ships.mjs";
import { SMALL_CRAFT } from "../module/constants/small-craft.mjs";
const ns="warhammer-dbc";
const fixture=()=>({system:{race:"necron"},flags:{[ns]:{necron:{shellId:"throne"}}},async update(changes){
  for(const [key,value] of Object.entries(changes)) {
    const path=key.split(".");
    const last=path.pop();
    path.reduce((acc,k)=>acc[k]??={},this)[last]=value;
  }
}});
test("Gauss • интервалы кубов, успехи и предел Pen",()=>{
  for (let die=1;die<=10;die++) for (let dos=1;dos<=5;dos++) {
    const r=gauss({gaussRating:2,maxDie:die,attackSuccesses:dos});
    assert.equal(r.min,die===10?2:0);
    assert.equal(r.loss,die>7||dos>1?2:0);
    assert.equal(r.pen,dos>=4||die>=8&&dos>=2?4:r.loss);
  }
  assert.equal(gauss({gaussRating:2,maxDie:7,stars:true}).loss,2);
});
test("Gauss • даже смешанный огонь ограничен 6 AP, разные зоны независимы",async()=>{
  globalThis.game={combat:{id:"qa",started:true,round:2}};
  try {
    const a=fixture(), d={gaussRating:3,maxDie:9};
    for (let i=0;i<3;i++) await scar(a,d,"body",[]);
    assert.equal(erosion(a,"body"),4);
    await scar(a,{...d,gaussHeavy:true},"body",[]);
    assert.equal(erosion(a,"body"),6);
    await scar(a,d,"head",[]);
    assert.equal(erosion(a,"head"),3);
    globalThis.game.combat.round++;
    await scar(a,{...d,entropicRating:2},"body",[]);
    assert.equal(erosion(a,"body"),11);
  } finally {delete globalThis.game;}
});
test("Ручная кнопка и автоматический бой сохраняют параметры попадания",()=>{
  const keys={maxDie:"10",gauss:"2",diceCount:"3",attackSuccesses:"4",synaptic:"2",noctilith:"1",antiArmour:"3",hyperphase:"1",voidSever:"1"};
  for(const parse of [parseDamageButtonDataset,dmgFromDataset]){
    const d=parse(keys);
    for(const [k,v] of Object.entries(readNecronHit(keys))) assert.equal(d[k],v,k);
  }
});
test("Щиты • строгие границы и порядок вычетов",()=>{
  assert.equal(fieldRating(44,"Щит",{hyperphase:true}),0);
  assert.equal(fieldRating(45,"Щит",{hyperphase:true,voidSever:true}),12);
  assert.equal(fieldRating(30,"Фазовый",{hyperphase:true,necronField:true}),30);
  assert.equal(fieldRating(40,"Стазис",{transdimensional:true}),20);
  assert.equal(fieldRating(80,"Обычный",{transdimensional:true}),0);
  assert.equal(fieldRating(7,"Обычный",{voidSever:true}),5);
  assert.equal(fieldRating(80,"Щит",{voidSever:true,weaponName:"Тахионная Стрела"}),0);
  assert.equal(fieldRating(80,"Титанический",{voidSever:true,weaponName:"Тахионная Стрела"}),80);
});
test("Царская защита • 19, 20, равенство на d10 и расход на раунд",async()=>{
  const a=fixture(), d={diceCount:3,rawDamage:25,lance:true,melta:true,extreme:true,meltaDoubled:true,penetration:10,basePenetration:5};
  let result=4;
  globalThis.game={combat:{started:true,id:"qa",round:1}};
  globalThis.Roll=class { async evaluate(){return {total:result}} };
  try {
    assert.equal(await rollQuantumShell(a,{...d,rawDamage:19}),null);
    const r=await rollQuantumShell(a,d);
    assert.deepEqual([r.damage.rawDamage,r.damage.penetration,r.damage.lance,r.damage.melta,r.damage.extreme],[13,5,false,false,false]);
    assert.equal(await rollQuantumShell(a,d),null);
    game.combat.round++;
    result=5;
    assert.equal((await rollQuantumShell(a,{...d,rawDamage:20})).success,false);
  } finally {delete globalThis.game;delete globalThis.Roll;}
});
test("Противоброневое, Энмитическое и Калибровка • разные цели", async()=>{
  globalThis.Roll=class { constructor(f){this.formula=f} async evaluate(){this.total=this.formula==="2d10"?12:4;return this} };
  try {
    const d={rawDamage:8,penetration:5,antiArmourRating:2,enmiticRating:1};
    assert.equal((await extraDice({type:"vehicle"},d)).rawDamage,20);
    assert.equal((await extraDice({type:"character"},d)).rawDamage,12);
    assert.equal((await extraDice({type:"horde"},d)).rawDamage,8);
    assert.equal(computeAimBonus("half",{quantumLock:true}),20);
    assert.equal(computeAimBonus("full",{quantumLock:true}),30);
  }finally{delete globalThis.Roll}
});
test("К’Тан • пересечение двух границ, обратное лечение и отсчёт",()=>{
  const t={id:"a",round:3,turn:2};
  let s=shardState(88,145,{},t);
  assert.equal(s.phase,1);
  s=shardState(87,145,s,t);
  assert.equal(s.phase,2);assert.deepEqual(s.spheres,[22,22]);
  s.spheres[0]=0;
  s=shardState(120,145,s,t);
  assert.equal(s.phase,2);assert.deepEqual(s.spheres,[0,22]);
  s=shardState(36,145,s,t);
  assert.ok(s.open);
  const x=shardState(0,180,{},t);
  assert.deepEqual([x.phase,x.spheres.length,x.goal],[3,3,6]);
  const a=advanceSeal(advanceSeal(advanceSeal(advanceSeal(x,2,true),2,true),1),1);
  assert.equal(a.success,3);
  assert.equal(shardState(0,180,a,{...t,round:4,turn:1}).operated,true);
  assert.equal(shardState(0,180,a,{...t,round:4}).detonated,true);
});
test("Кузня • доступ, число слотов, стоимость, контроль",()=>{
  assert.deepEqual(planForge({cr:2,base:bases[0],mods:[mods[0]]}),{cap:3,slots:1,bank:55,lm:8,valid:true});
  assert.equal(planForge({cr:6,base:bases[0],mods:mods.slice(0,2)}).valid,false);
  assert.equal(planForge({cr:6,base:bases[9],mods:[],heavy:true}).valid,false);
  assert.equal(planForge({cr:0,role:3,base:bases[7],mods:[]}).valid,true);
});
test("Кампания • таблицы из книги и независимые броски генератора",()=>{
  for(const [key,n] of Object.entries({domain:4,court:4,crisis:10,custom:10,prison:4,gallery:4,diorama:5,exhibit:8,breach:10,aspects:6,power:6,room:8,event:20,world:10,program:10,anomaly:10})) {
    assert.equal(TABLES[key].length,n,key);assert.ok(TABLES[key].flat().every(Boolean));
  }
  const w=generateWorld([1,4,7,10,5,8]);
  assert.equal(w[1][1],TABLES.world[3][2]);assert.equal(w[5][1],TABLES.anomaly[7][1]);
  assert.equal(NECRON_SHIP_COMPONENTS.length,38);
  assert.equal(SMALL_CRAFT.filter(i=>i.system.book==="necrons").length,4);
});
test("Arc • сохраняет формулу со слагаемым и ручные правки",()=>{
  const arc={key:"arc",rating:8,rating2:1};
  const item={name:"Тесла",type:"weapon",system:{book:"necrons",special:"Arc (8/1d10+7)",weaponProps:[arc]}};
  const desired=[{...arc,rating2Text:"1d10+7"}];
  const want={...item,system:{...item.system,weaponProps:desired}};
  assert.deepEqual(patch920(item,want),{"system.weaponProps":desired});
  assert.deepEqual(patch920(want,want),{});
  arc.rating2Text="2d10+9";
  assert.deepEqual(patch920(item,want),{});
});
test("Точечная миграция не трогает пользовательские правки",()=>{
  const d={name:"x",type:"weapon",system:{book:"necrons",damage:"2d10",profiles:["Мой"]}};
  const want={...d,system:{...d.system,damage:"1d10",profiles:["Новый"]}};
  const original={damage:"2d10",profiles:[]};
  assert.deepEqual(patch920(d,want,original),{"system.damage":"1d10"});
  assert.deepEqual(patch920({...d,flags:{[ns]:{lockSync:true}}},want,original),{});
  assert.deepEqual(patch920(want,want,original),{});
});
