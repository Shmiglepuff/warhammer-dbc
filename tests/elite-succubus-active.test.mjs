import test from "node:test";
import assert from "node:assert/strict";
import {basesTouch, pairedWeapons, recentMelee, currentShow, showOffSuppresses, brideBonus,
  counterCost, stancePayment, followUpStrike,succubusKey} from "../module/elite/succubus-rules.mjs";
import {succubusTools,prepareSuccubusAttack} from "../module/elite/succubus-active.mjs";
import {wychTalentsAllowed} from "../module/elite/wych.mjs";
const ns="warhammer-dbc";
const sword=(id,type="lowtech")=>({id,type:"weapon",system:{equipped:true,weaponType:type,weaponClass:"melee"}});
const talent=name=>({type:"talent",name,id:name});
const trait=name=>({...talent(name),type:"trait"});
const actor=(uuid,items=[])=>({uuid,items,system:{characteristics:{inf:{bonus:6}}},flags:{[ns]:{}}});

test("Стойка сочетается с другой стойкой, требует два разных оружия одного типа",()=>{
  const a=actor("Actor.a",[sword("one"),sword("two","power")]);
  assert.equal(pairedWeapons(a).length,0);
  a.items.push(sword("three"));
  assert.deepEqual(pairedWeapons(a).map(i=>i.id),["one","three"]);
  Object.assign(a.flags[ns],{hudMainHand:"one",hudOffHand:"two"});
  assert.equal(pairedWeapons(a).length,0);
  a.flags[ns].hudOffHand="three";
  assert.equal(pairedWeapons(a).length,2);
  a.items[2].system.equipped=false;
  assert.equal(pairedWeapons(a).length,0);
  assert.equal(succubusKey(talent("Шторм Клинков")),undefined);
  assert.equal(succubusKey(trait("Storm of Blades/Шторм Клинков")),"stance");
});

test("Учитываются габариты, высота, граница базы, контакт с собой исключён",()=>{
  const a={id:"a",x:100,y:100,parent:{grid:{size:100}},width:1,height:2};
  const b={...a,id:"b",x:200,y:200};
  assert.ok(basesTouch(a,b));
  assert.ok(basesTouch(b,a));
  assert.equal(basesTouch(a,{...b,x:250}),false);
  assert.equal(basesTouch(a,{...b,x:150}),false);
  assert.equal(basesTouch(a,{...b,elevation:5}),false);
  assert.equal(basesTouch(a,{...b,id:"a"}),false);
});

test("При Натиске расходуются 1 ОД и обычная Реакция, 6+ срабатывает только раз",()=>{
  const budget={ap:2,apMax:2,react:2,typed:{base:1,parryOnly:1}};
  const cost=stancePayment(budget);
  assert.deepEqual(cost,{ap:1,typed:{base:0,parryOnly:1}});
  assert.equal(stancePayment({...budget,...cost}),null);
  assert.equal(stancePayment({...budget,ap:0}),null);
  assert.deepEqual(stancePayment({...budget,...cost},true),{ap:2,typed:budget.typed});
  assert.equal(followUpStrike("charge",{hit:true,deg:5}),false);
  assert.equal(followUpStrike("charge",{hit:false,deg:6}),false);
  assert.equal(followUpStrike("charge",{hit:true,deg:6}),true);
  assert.equal(followUpStrike("extra",{hit:true,deg:15}),false);
});

test("Список контратак разделяет персонажей и раунды, включая обычную Контратаку",()=>{
  const a=actor("a"),b=actor("b"),c=actor("c");
  const combat={id:"A",round:7};
  assert.equal(counterCost(a,b,true,combat),0);
  a.flags[ns].counterAttackUsed={target:b.uuid};
  assert.equal(counterCost(a,b,false,combat),null);
  assert.equal(counterCost(a,c,false,combat),1);
  a.flags[ns].succubusCounters={combat:"A",round:7,targets:["b","c"]};
  assert.equal(counterCost(a,c,false,combat),null);
  assert.equal(counterCost(a,c,true,{...combat,round:8}),0);
});

test("Предводительница · подчинённые, источники и сроки двух независимых бонусов",()=>{
  const a=actor("a",[talent("Show–Off")]),b=actor("b"),c=actor("c");
  const combat={id:"A",round:1,turn:1,turns:[{id:"b"},{id:"a"}],combatants:[{actor:a}]};
  const s=a.flags[ns];
  s.succubusMelee=recentMelee(a,combat,[b.uuid]);
  s.succubusShow={combat:"A",source:"a",round:1,failed:[c.uuid]};
  const bonuses=(t,j,p)=>brideBonus([{commander:a,presence:p},{commander:a,presence:p}],t,j,combat);
  assert.ok(currentShow(a,combat));
  assert.equal(showOffSuppresses(b,combat),false);
  assert.ok(showOffSuppresses(c,combat));
  assert.equal(bonuses(b,true,true).total,20);
  assert.equal(bonuses(c,true,false).total,6);
  assert.equal(bonuses(c,true,true).total,26);
  assert.equal(bonuses(b,false,true).total,0);
  combat.round=2;combat.turn=0;
  s.succubusMelee=recentMelee(a,combat,[c.uuid]);
  assert.equal(bonuses(b,true,true).total,40);
  assert.equal(bonuses(c,true,true).total,26);
  combat.turn=1;
  assert.equal(showOffSuppresses(c,combat),false);
  assert.equal(bonuses(c,true,true).total,20);
  combat.round=3;
  assert.equal(bonuses(b,true,true).total,20);
  assert.equal(bonuses(c,true,true).total,40);
});

test("Условие костюма проверяется для талантов, но не закрывает черту",async()=>{
  const items=[trait("Шторм Клинков"),talent("Прерогатива Удара"),talent("Предводительница Невест Смерти"),talent("Рисовка")];
  const a=actor("a",items);
  const can=i=>succubusTools(a,items[i],{edit:true}).actions.length;
  assert.deepEqual([can(0),can(1),can(2)],[1,1,1]);
  items.push({type:"armor",name:"Кираса",system:{equipped:true}});
  assert.equal(wychTalentsAllowed(a),false);
  assert.deepEqual([can(0),can(1),can(2)],[1,0,0]);
  const ctx={opts:{forcedRoll:3},threshold:42};
  await prepareSuccubusAttack(a,null,{},ctx);
  assert.equal(ctx.threshold,42);
});

test("Удаление боя снимает только его временные флаги, одной записью на персонажа",async()=>{
  const {endSuccubusBattle}=await import("../module/elite/succubus-active.mjs");
  const a=actor("Actor.a");
  a.flags[ns]={succubusMove:{combat:"trial"},succubusMelee:{combat:"trial"},succubusStrike:{combat:"other"}};
  const calls=[];
  a.update=async data=>calls.push(data);
  const old=globalThis.game,oldFoundry=globalThis.foundry;
  try {
    globalThis.game={users:{activeGM:{id:"gm"}},user:{id:"gm"},actors:[a]};
    globalThis.foundry={data:{operators:{ForcedDeletion:{create:()=>"clear"}}}};
    await endSuccubusBattle({id:"trial",combatants:[{actor:a}]});
    assert.deepEqual(calls,[{["flags."+ns+".succubusMelee"]:"clear",["flags."+ns+".succubusMove"]:"clear"}]);
    globalThis.foundry=undefined;
    await endSuccubusBattle({id:"trial",combatants:[]});
    assert.deepEqual(calls[1],{["flags."+ns+".-=succubusMelee"]:null,["flags."+ns+".-=succubusMove"]:null});
  } finally {globalThis.game=old;globalThis.foundry=oldFoundry;}
});

test("Кровавый Танцор · поле в предпросмотре Пилы и реальной атаке, оригинал оружия неизменен",async()=>{
  const { buildAttackDialogModel } = await import("../module/sheets/character/attack-calc.mjs");
  const { buildAttackProfile } = await import("../module/combat/attack/profile.mjs");
  const item={...sword("blade"),name:"Клинок Ведьмы"};
  Object.assign(item.system,{damage:"1d10",quality:"common",weaponProps:[]});
  const owner=actor("Actor.wych",[item,{...talent("Кровавый Танцор"),system:{}}]);
  owner.system.characteristics.ws={total:58,bonus:5};
  owner.system.characteristics.s={total:51,bonus:5};
  const sh={actor:owner,_getFatiguePenalty:()=>0};
  const previous=globalThis.game;
  try {
    globalThis.game={user:{targets:new Set()},settings:{get:()=>false}};
    const preview=()=>buildAttackDialogModel(sh,item,{forceMelee:true});
    const profile=()=>buildAttackProfile(owner,item,"charge",{});
    assert.ok(preview().wp.powerField);
    assert.ok(profile().wp.powerField);
    assert.deepEqual(item.system.weaponProps,[]);
    owner.items.push({type:"armor",name:"Кираса",system:{equipped:true}});
    assert.equal(preview().wp.powerField,false);
    assert.equal(profile().wp.powerField,false);
    assert.deepEqual(item.system.weaponProps,[]);
  } finally {globalThis.game=previous;}
});
