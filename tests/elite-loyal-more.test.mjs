import test from "node:test";
import assert from "node:assert/strict";
import { anathemaPrayer, loyalRules, loyalTargetKey, verdictFor } from "../module/elite/loyal-rules.mjs";
import { loyalAttack, loyalAttackContext, loyalPsyFx, loyalReactions, loyalSpendHandled, applyLoyalCharacteristics, applyLoyalDerived } from "../module/elite/loyal-passives.mjs";
import { overheats, adjustReactions, ritualDamage } from "../module/elite/loyal-cycle.mjs";
import { addPainForDamage, runLoyalAction } from "../module/elite/loyal.mjs";
import { builtInArmorShieldFor } from "../module/constants/drukhari-armor-fields.mjs";

const ns = "warhammer-dbc";
const actor = (key, ...ids) => {
  const items = ids.map(id=>({id, ...loyalRules.get(id)}));
  items.get = id => items.find(i=>i.id===id);
  return {
    items, isOwner:true, name:key, uuid:"Actor."+key,
    system:{characteristics:{wp:{bonus:3},ag:{bonus:4},per:{bonus:6}},wounds:{value:10,max:20},fate:{value:1}},
    flags:{[ns]:{loyalTactics:{},loyalLedger:{}}},
    async update(patch){
      for(const [k,v] of Object.entries(patch)){
        const keys=k.split("."), last=keys.pop();
        const obj=keys.reduce((o,key)=>o[key]??={},this);
        obj[last]=v;
      }
    }
  };
};
const run=(a,id,k)=>runLoyalAction({actor:a,isEditable:true},a.items.get(id),"loyal:"+id+":"+k);
const target=b=>{game.user.targets=new Set([{actor:b}]);};
const tactic=a=>a.flags[ns].loyalTactics;
const setup=t=>{
  const original=globalThis.game, ui=globalThis.ui;
  globalThis.game={combat:{id:"C",started:true,round:1,turn:0,turns:[]},user:{targets:new Set()}};
  globalThis.ui={notifications:{info(){},warn(){}}};
  t.after(()=>{globalThis.game=original;globalThis.ui=ui;});
};
const profile=(actor,name="Чёрный меч")=>{
  const fx={pen:0,dmg:0,critBonus:0}, entries=[];
  loyalAttack(actor,{name,system:{}},{isMelee:true,entries,fx,opts:{talentToggles:["loyal-sentence"]}});
  return {fx,entries};
};

test("Слоги независимы для каждого противника. На половине Ран ОС не списывается",async t=>{
  setup(t);
  const a=actor("A","names"),b=actor("B"),c=actor("C");
  const count=x=>a.flags[ns].loyalLedger.names[loyalTargetKey(x)].count;
  c.system.wounds.value=11;
  for(let i=1;i<=3;i++){
    game.combat.round=i;
    for(const enemy of [b,c]){
      target(enemy);
      assert.equal(await run(a,"names","name"),true);
      assert.equal(await run(a,"names","name"),false);
      assert.equal(count(enemy),i);
    }
  }
  target(b);
  await run(a,"names","invoke");
  assert.equal(a.system.fate.value,1);
  target(c);
  await run(a,"names","invoke");
  assert.equal(a.system.fate.value,0);
  assert.equal(await run(a,"names","invoke"),false);
  await run(a,"names","unname");
  assert.deepEqual([count(b),count(c)],[3,0]);
});
test("Приговор не переносится между противниками, ограничен W.b и не добавляет старый заряд",async t=>{
  setup(t);
  const a=actor("A","circle"),b=actor("B"),c=actor("C");
  target(b);
  assert.equal(await run(a,"circle","mark"),true);
  assert.equal(await run(a,"circle","mark"),false);
  assert.equal(await run(a,"circle","extra"),true);
  await run(a,"circle","armor");
  assert.equal(profile(a).fx.pen,0);
  await run(a,"circle","critical");
  assert.equal(await run(a,"circle","armor"),false);
  assert.equal(profile(a).fx.pen,2);
  assert.equal(profile(a).fx.critBonus,1);
  assert.equal(profile(a,"Топор").fx.pen,0);
  target(c);
  assert.equal(profile(a).fx.pen,0);
  await run(a,"circle","mark");
  assert.equal(verdictFor(a,b).count,2);
  game.combat.round++;
  target(b);
  await run(a,"circle","mark");
  assert.equal(await run(a,"circle","extra"),false);
  assert.equal(verdictFor(a,c).count,1);
  assert.equal(loyalSpendHandled({name:"Круг Суда (Поединок)"}),true);
  game.combat.id="D";
  assert.equal(verdictFor(a,b),null);
});
test("Перегрев на границе двух раундов. Синхронный Срыв не удваивает Зверя",t=>{
  setup(t);
  const combat=game.combat, old={choice:"beast",combat:"C",round:1};
  assert.equal(overheats(old,"beast",combat),false);
  assert.equal(overheats(old,"machine",combat),true);
  combat.round++;
  assert.equal(overheats(old,"machine",combat),true);
  combat.round++;
  assert.equal(overheats(old,"machine",combat),false);
  const dog=actor("Мастиф"), flags=tactic(dog);
  flags.dual={choice:"beast",loyalty:57};
  flags.chrome={choice:"turret"};
  const shot=type=>{
    const out={hit:[],toggles:[]};
    loyalAttackContext(dog,{system:{weaponClass:"pistol",weaponType:type}}, {}, out);
    return out.hit.map(h=>h.mod);
  };
  assert.deepEqual(shot("laser"),[]);
  flags.hound={choice:"overload"};
  assert.deepEqual(shot("laser"),[10]);
  assert.deepEqual(shot("plasma"),[]);
  assert.equal(loyalReactions(dog).base,1);
  const ctx={actor:dog,system:dog.system,traitCharBonus:{},traitCharValueBonus:{},traitSpeedMod:0};
  applyLoyalCharacteristics(ctx);
  applyLoyalDerived(ctx);
  assert.equal(ctx.traitCharBonus.per,2);
  assert.equal(ctx.traitSpeedMod,2);
  assert.equal(dog.system.loyalty,57);
});
test("Шаман усиливает ровно одну манифестацию. Кхорн учитывает только полученный урон",()=>{
  const a=actor("A"), flags=tactic(a);
  flags.sacrifice={choice:"maximum",lost:4};
  assert.equal(profile(a).fx.dmg,8);
  assert.deepEqual(profile(a).entries,[{key:"tainted"}]);
  flags.sacrifice={choice:"tzeentch",cast:false};
  flags.horns={choice:"invoke"};
  function psy(){
    const fx={notes:[],phenMod:0,ePR:0,testMod:0};
    loyalPsyFx(a,{},fx);
    return [fx.phenMod,fx.ePR,fx.testMod,!!fx.loyalForcePhen];
  }
  assert.deepEqual(psy(),[10,4,20,true]);
  flags.sacrifice.cast=true;
  flags.horns.choice="spent";
  assert.deepEqual(psy(),[0,2,0,false]);
});
test("Реакция, потраченная до активации усиления, не возвращается",async t=>{
  setup(t);
  const a=actor("Мастиф"), member=actor("member");
  member.actor=a;
  game.combat.turns=[member];
  member.flags[ns].typedReactions={base:0,total:0,seq:4,round:1,turn:0,combatId:"C"};
  member.flags[ns].turnBudget={ap:1,react:0};
  await adjustReactions(a,game.combat,1,{"flags.warhammer-dbc.loyalTactics.hound":{choice:"overload"}});
  const result=member.flags[ns];
  assert.equal(result.typedReactions.base,1);
  assert.equal(result.turnBudget.reactMax,2);
  assert.equal(result.turnBudget.ap,1);
  assert.equal(result.typedReactions.seq,5);
});
test("Либрариум ограничен I.b и не даёт Слог посторонней цели",async t=>{
  setup(t);
  const a=actor("A","library","names"),b=actor("B"),c=actor("C");
  a.system.characteristics.int={bonus:1};
  const ledger=a.flags[ns].loyalLedger;
  ledger.names={Actor_B:{count:3},Actor_C:{count:3}};
  target(b);
  assert.equal(await run(a,"library","inscribe"),true);
  assert.equal(ledger.names.Actor_B.count,0);
  target(c);
  assert.equal(await run(a,"library","inscribe"),false);
  assert.equal(await run(a,"library","recall"),false);
  target(b);
  await run(a,"library","recall");
  assert.equal(ledger.names.Actor_B.count,1);
  assert.equal(await run(a,"library","recall"),false);
  await run(a,"library","forget");
  target(c);
  assert.equal(await run(a,"library","inscribe"),true);
});
test("Физически заряженный Кракен не получает бонус повторно через панель Вахты",()=>{
  const a=actor("A","ammo");
  a.items.push({id:"round",type:"ammo",name:"Кракен / Kraken"});
  const fx={pen:0};
  loyalAttack(a,{system:{weaponType:"bolt",loadedAmmoId:"round"}},{isMelee:false,entries:[],fx,opts:{talentToggles:["loyal-kraken"]}});
  assert.equal(fx.pen,0);
  assert.equal(fx.loyalRangeMult,undefined);
});
test("Маятник меняет единственное встроенное поле при Cor ≤20, теряет усиление при снятии трейта",()=>{
  const a=actor("Чемпион","pendulum");
  const suit={type:"armor",name:"Armour of Faith / Доспех Веры (Астартес)"};
  const shield=()=>builtInArmorShieldFor(suit,a);
  a.system.corruption={value:20};
  assert.equal(shield().ratingMax,35);
  a.flags[ns].lengMap={"Чемпион Императора":{value:2}};
  assert.equal(shield().ratingMax,45);
  a.flags[ns].lengMap["Чемпион Императора"].value=10;
  assert.equal(shield().ratingMax,50);
  assert.equal(shield().overloadThreshold,5);
  a.flags[ns].loyalLedger.pendulum={overload:true};
  assert.equal(shield(),null);
  a.items.length=0;
  assert.equal(shield().ratingMax,35);
  a.system.corruption.value=21;
  assert.equal(shield(),null);
});
test("Из двух замен характеристики инициативы действует лучшая, просроченные эффекты не действуют",t=>{
  setup(t);
  const a=actor("Группа"), effects=tactic(a);
  effects.noosphere={choice:"link",int:6};
  effects.relay={choice:"sync",shared:8};
  effects.hound={choice:"overload",combat:"old",endRound:5};
  game.combats=new Map([["C",game.combat]]);
  const system={initiative:5,talentInitMod:1};
  applyLoyalDerived({actor:a,system});
  assert.equal(system.initiative,9);
  assert.equal(system.talentInitMod,5);
  assert.equal(loyalReactions(a).base,0);
});
test("Боль не накапливается от ритуала, после него снова учитываются попадания",()=>{
  const a=actor("Шаман","pain"), update={system:{wounds:{value:8}}}, opts={whAblativeHandled:true};
  ritualDamage.add(a);
  addPainForDamage(a,update,opts);
  assert.equal(update.flags,undefined);
  ritualDamage.delete(a);
  addPainForDamage(a,update,opts);
  assert.equal(update.flags[ns].loyalPain,1);
});
test("Защита от двойного нажатия и чужого сброса работает и на общем эффекте",async t=>{
  setup(t);
  const a=actor("A","ritual"),b=actor("B"),c=actor("C","ritual");
  target(b);
  assert.deepEqual(await Promise.all([run(a,"ritual","chief"),run(a,"ritual","chief")]),[true,false]);
  await run(c,"ritual","blood");
  assert.equal(tactic(b).ritual.source,a.uuid);
  await run(c,"ritual","clear");
  assert.equal(tactic(b).ritual.choice,"chief");
});
test("Очищение различает Порчу Провала, сохраняет предел сессии и минимум 10",async t=>{
  setup(t);
  const a=actor("A","cleanse");
  a.system.corruption={value:14};
  await run(a,"cleanse","failure");
  assert.equal(a.system.corruption.value,14);
  await run(a,"cleanse","failure");
  assert.equal(a.system.corruption.value,13);
  for(let i=0;i<5;i++)await run(a,"cleanse","kill");
  assert.equal(a.system.corruption.value,11);
  await run(a,"cleanse","reset");
  await run(a,"cleanse","kill");
  assert.equal(await run(a,"cleanse","kill"),false);
  assert.equal(a.system.corruption.value,10);
});
test("Приказы, передачи и Когниция ограничены раундом и источником",async t=>{
  setup(t);
  const a=actor("A","telemetry","cadence","orders","maniple"),b=actor("B");
  a.system.cognition={value:3};
  target(b);
  assert.equal(await run(a,"telemetry","data3"),true);
  assert.equal(await run(a,"telemetry","data2"),false);
  assert.equal(a.system.cognition.value,2);
  assert.equal(await run(a,"maniple","order"),true);
  assert.equal(a.system.cognition.value,0);
  await run(a,"orders","fire");
  assert.equal(await run(a,"cadence","fire"),false);
  assert.equal(await run(a,"cadence","move"),true);
  assert.equal(tactic(b).orders.choice,"fire");
  assert.equal(tactic(b).cadence.choice,"move");
  game.combat.round++;
  assert.equal(await run(a,"telemetry","data3"),false);
});
test("При передаче штриха Ка’та уязвимость не наследуется",async t=>{
  setup(t);
  const a=actor("A","example","kata"),b=actor("B");
  target(b);
  assert.equal(await run(a,"example","part"),false);
  await run(a,"kata","kaptaris");
  assert.equal(await run(a,"example","part"),true);
  const system={movement:{charge:12}};
  applyLoyalDerived({actor:b,system});
  assert.equal(system.movement.charge,12);
  assert.equal(await run(a,"example","full"),false);
  assert.equal(tactic(b).example.choice,"part");
  game.combat.round++;
  assert.equal(await run(a,"example","full"),false);
  game.combat.id="new-combat";
  await run(a,"kata","kaptaris");
  assert.equal(await run(a,"example","full"),true);
  applyLoyalDerived({actor:b,system});
  assert.equal(system.movement.charge,0);
});
test("Торжественная Анафема работает только с Катехизисом, фокус не применяется на пути Charm",async t=>{
  setup(t);
  const a=actor("A","anathemaPrayer"), prayer={name:"Катехизис Изгнания"};
  await run(a,"anathemaPrayer","focus3");
  assert.equal(anathemaPrayer(a,prayer).focus,15);
  assert.equal(anathemaPrayer(a,prayer,true).focus,0);
  assert.equal(anathemaPrayer(a,{name:"Гимн Крестового Похода"}),null);
  await run(a,"anathemaPrayer","focus0");
  assert.equal(anathemaPrayer(a,prayer).focus,0);
  a.items.length=0;
  assert.equal(anathemaPrayer(a,prayer),null);
});
