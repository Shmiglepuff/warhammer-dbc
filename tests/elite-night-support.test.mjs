import {test} from "node:test";
import assert from "node:assert/strict";
import { nightTools, nightSupport, nightMorale, wallArmor, sightParryModifier } from "../module/elite/night-support.mjs";
import { refusesEnergy, hasNectar, switchDependence } from "../module/elite/passive-rules.mjs";
import { evaluateTokenCover } from "../module/combat/tactical-geometry.mjs";

const ns="warhammer-dbc";
const guard={uuid:"Actor.guard",system:{absorption:{body:30,terminatorBody:13}}};
const ally={flags:{[ns]:{nightSupport:{
  wall:{combat:"fight", scene:"scene", from:guard.uuid,token:"tank"},
  kings:{combat:"fight", name:"A",value:55},
  gaze_Actor_guard:{combat:"fight",from:guard.uuid,round:2,failed:true}
}}}};
const context = t => {
  const prior = { game:globalThis.game, canvas:globalThis.canvas };
  t.after(()=>Object.assign(globalThis,prior));
  globalThis.game={combat:{id:"fight",started:true,round:2}};
  globalThis.canvas={scene:{id:"scene",grid:{size:100,distance:1,units:"m"}},tokens:{
    get:()=>({actor:guard,center:{x:400,y:400},w:100})
  }};
};

test("Стена Ночи учитывает только AP доспеха и направление стрельбы",t=>{
  context(t);
  assert.equal(wallArmor(guard),6);
  const cover=(x,y,targetX,opts={})=>evaluateTokenCover({x,y},{actor:ally,center:{x:targetX,y:400}},{walls:[],regions:[],...opts});
  assert.equal(cover(100,400,600).coverAP,6);
  assert.equal(cover(100,400,700).hasCover,false);
  assert.equal(cover(700,400,500).hasCover,false);
  assert.equal(cover(100,400,500,{isMelee:true}).hasCover,false);
  assert.equal(cover(100,400,500,{walls:[{c:[200,0,200,600],coverAP:11}]}).coverAP,11);
});

test("Кровавый Взор привязан к атакующему, раунду и бою",t=>{
  context(t);
  const message=id=>({getFlag:()=>({actorUuid:id})});
  assert.equal(sightParryModifier(ally,message("Actor.other")),0);
  assert.equal(sightParryModifier(ally,message(guard.uuid)),-20);
  game.combat.round++;
  assert.equal(sightParryModifier(ally,message(guard.uuid)),0);
  game.combat.id="next";
  assert.equal(nightSupport(ally,"wall"),null);
});

test("Кровь Королей не вытесняет более сильного командира и не влияет на атаки",t=>{
  context(t);
  const superior={presence:{willpower:true,commanderW:60}};
  const morale={kind:"morale"};
  assert.equal(nightMorale(ally,superior,morale),superior);
  assert.equal(nightMorale(ally,{},morale).presence.commanderW,55);
  assert.deepEqual(nightMorale(ally,{},{kind:"attack"}),{});
  game.combat.started=false;
  assert.deepEqual(nightMorale(ally,{},morale),{});
});

test("Чужая карточка и одноимённая черта не дают управляющих действий",()=>{
  const item={type:"talent",name:"Executioner / Палач"};
  assert.deepEqual(nightTools(guard,item,{edit:false}).actions,[]);
  assert.equal(nightTools(guard,{...item,type:"trait"},{edit:true}),undefined);
});

test("Отвергни Пламя проверяет итоговый тип боеприпаса и активную черту",()=>{
  const trait={type:"trait",name:"Forsake the Flame / Отвергни Пламя",system:{}};
  const actor={items:[trait]};
  assert.equal(refusesEnergy(actor,{effDmgType:"energy",ammoDmgType:"impact"}),false);
  assert.equal(refusesEnergy(actor,{effDmgType:"impact",ammoDmgType:"energy"}),true);
  trait.system.disabled=true;
  assert.equal(refusesEnergy(actor,{effDmgType:"energy"}),false);
});

test("Нектар Богов перемещает единственную зависимость, сохраняя исходные свойства",async()=>{
  const first={id:"a",type:"drug",system:{drugCategory:"narcotic",addiction:{hasAddiction:true,isAddicted:true}}};
  const second={id:"b",type:"drug",system:{drugCategory:"narcotic",addiction:{}}};
  const item={type:"talent",name:"Nectar Of The Gods / Нектар Богов"};
  let patches;
  const owner={items:[first,second,item],system:{conditions:{}},
    updateEmbeddedDocuments:async(_,changes)=>{patches=changes;},
    update:async changes=>assert.equal(changes["system.conditions.addicted"],true)};
  assert.equal(hasNectar(owner,second),true);
  assert.equal(hasNectar(owner,{type:"drug",system:{drugCategory:"medicine"}}),false);
  await switchDependence(owner,second);
  assert.deepEqual(patches[0],{_id:"a","system.addiction.isAddicted":false});
  assert.equal(patches[1]["system.addiction.isAddicted"],true);
});