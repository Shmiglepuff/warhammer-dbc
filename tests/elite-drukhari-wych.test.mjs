import test from "node:test";
import assert from "node:assert/strict";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { EliteBecomeMixin } from "../module/sheets/character/elite-become.mjs";
import { canAcquireSuccubus, eliteReqRows } from "../module/sheets/character/elite-requirements.mjs";
import { calcEliteXpCost, countEscalatingElites, hasWychDiscount, hasAllWychBaseTalents } from "../module/helpers/elites.mjs";
import { arenaDamage, arenaWeapon, arenaDrugs, arenaChoices, queueArena, pendingArena, settleArena } from "../module/elite/wych-arena.mjs";
import { arenaPenalty, xenosTestMods } from "../module/elite/xenos-passives.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";
import { validateDamageRelay } from "../module/helpers/socket-auth/validate-damage.mjs";
import { applyDamageToVehicle } from "../module/combat/vehicle/damage.mjs";
import { applyDamageToHorde, applyVolleyToHorde } from "../module/combat/damage/apply-horde.mjs";

const ns = "warhammer-dbc";
const [witch, succubus, tamer, gladiator] = ["Ведьма","Суккуб","Укротитель","Гладиатор"].map(name => ELITE_ARCHETYPES.find(e => e.name === name));
const talents = () => ["Shaving Dance / Бритвенный Танец","Агонизирующий Танец","Power Dance","Иракнае","Hydrae"]
  .map(name => ({type:"talent",name}));
const mock = (elites = [], items = []) => {
  const actor = {
    uuid:"Actor.test",isOwner:true,flags:{[ns]:{}},items,system:{
      race:"drukhari",bio:{gender:"Женщина"},eliteArchetypes:elites,wounds:{value:20,max:20},experience:{current:20000}
    },
    async update(patch) {
      await Promise.resolve();
      for (const [k,v] of Object.entries(patch)) {
        const path = k.split(".");
        const key = path.pop();
        const obj = path.reduce((o,p) => o[p] ??= {},this);
        obj[key] = v;
      }
    }
  };
  items.get = id => items.find(i=>i.id === id);
  const sheet = Object.assign(new EliteBecomeMixin(),{actor});
  const buy = (entry,mode="add",pay=true,opts={}) => sheet._setEliteName(entry.name,entry,pay,mode,opts);
  return {actor,buy,cost:entry=>calcEliteXpCost(entry,actor),paid:()=>actor.system.eliteArchetypes.map(o=>o.xp)};
};

test("Для Суккуба нужна Ведьма, пол из биографии и допустимая субраса. ГМ может выдать вручную",async t=>{
  const { actor, buy, paid } = mock([{name:tamer.name,xp:2000}]);
  const prior = globalThis.game;
  t.after(()=>{globalThis.game=prior;});
  globalThis.game={user:{isGM:false}};
  assert.equal(canAcquireSuccubus(actor,"add"),false);
  assert.ok(eliteReqRows(succubus,actor).some(r=>r.ok===false && r.text.includes("Ведьма")));
  await buy(succubus);
  assert.deepEqual(paid(),[2000]);
  actor.system.eliteArchetypes = ["Ведьма"];
  assert.equal(canAcquireSuccubus(actor,"add"),true);
  assert.equal(canAcquireSuccubus(actor,"replace"),false);
  actor.system.subrace="mandrake";
  assert.equal(canAcquireSuccubus(actor,"add"),false);
  actor.system.subrace="trueborn";
  actor.system.bio.gender="м";
  assert.equal(canAcquireSuccubus(actor,"add"),false);
  actor.system.bio.gender="Female";
  assert.equal(canAcquireSuccubus(actor,"add"),true);
  actor.system.eliteArchetypes=[{name:"Укротитель",xp:2000}];
  game.user.isGM=true;
  await buy(succubus,"add",false);
  assert.deepEqual(paid(),[2000,0]);
});

test("Пять разных талантов без Невесты. Приобретение и повторная выдача не переоценивают историю",async()=>{
  const {actor,buy,cost,paid} = mock();
  assert.equal(cost(witch),3500);
  await buy(witch);
  actor.items.push(...talents().slice(0,4),{type:"talent",name:"Bloodbride"},{type:"talent",name:"Hydraeus"});
  assert.equal(hasAllWychBaseTalents(actor),false);
  assert.equal(cost(succubus),6000);
  actor.items.push(...talents().slice(-1),{type:"armor",system:{equipped:true},name:"Carapace"});
  assert.equal(cost(succubus),3000);
  assert.equal(cost(succubus),3000);
  await buy(witch,"replaceOne");
  assert.equal(hasWychDiscount(actor,succubus.name),true);
  await Promise.all([buy(succubus),buy(succubus),buy(tamer)]);
  assert.deepEqual(paid(),[3500,3000,8000]);
  assert.equal(actor.system.experience.spentElite,14500);
  assert.equal(countEscalatingElites(actor),3);
  assert.equal(countEscalatingElites(actor,{beforeName:tamer.name}),2);
  assert.equal(actor.flags[ns].wychDiscountUsed,succubus.name);
  actor.items.splice(0, actor.items.length, ...talents());
  await buy(succubus,"replaceOne");
  assert.deepEqual(paid(),[3500,3000,8000]);
  assert.equal(cost({name:"Новая",xpCost:1000}),8000);
});

test("Старые 2000 и 6000 XP сохранены, новая льгота после двух покупок даёт базовую цену",async()=>{
  const {actor,buy,cost,paid}=mock([{name:"Ведьма",xp:2000},{name:"Суккуб",xp:6000}],talents());
  await buy(witch,"replaceOne");
  await buy(succubus,"replaceOne");
  await buy({name:"Выдача ГМ",xpCost:800},"add",false);
  assert.equal(cost(tamer),2000);
  await buy(tamer);
  assert.deepEqual(paid(),[2000,6000,0,2000]);
  assert.equal(cost({name:"Новая",xpCost:1000}),16000);
  assert.equal(actor.flags[ns].wychDiscountUsed,tamer.name);
});

test("Гладиатор стоит ровно 500 XP, не умножает следующий слот и погашает готовую льготу",async()=>{
  const {actor,buy,cost,paid}=mock([{name:"Ведьма",xp:3500}],talents());
  actor.system.archetype="numen";
  assert.equal(calcEliteXpCost(gladiator,actor,{slotIndex:4,freezeSlot:true,burnFate:true}),500);
  actor.system.archetype="drPitFighter";
  await buy(gladiator);
  assert.deepEqual(paid(),[3500,500]);
  assert.equal(countEscalatingElites(actor),1);
  assert.equal(cost(succubus),6000);
});

test("Усиление учитывает вид оружия, только активные наркотики и стимуляторы, предел конкретного кубика",()=>{
  const weapon=(weaponClass,weaponType,drukhari=false)=>({name:"Оружие",type:"weapon",system:{weaponClass,weaponType,drukhari}});
  assert.equal(arenaWeapon(weapon("thrown","exotic")),true);
  assert.equal(arenaWeapon(weapon("thrown","grenade",true)),false);
  assert.equal(arenaWeapon(weapon("melee","primitive",true)),true);
  assert.equal(arenaWeapon(weapon("melee","primitive")),false);
  assert.equal(arenaWeapon(weapon("melee","power",true)),false);
  const blades = AELDARI_WEAPONS.filter(w => w.folder?.join("/") === "Друкхари/Рукопашное/Примитивное");
  assert.ok(blades.length > 10 && blades.every(arenaWeapon));
  assert.ok(!AELDARI_WEAPONS.filter(w => w.folder?.some(s => s.includes("Гранаты"))).some(arenaWeapon));
  assert.ok(arenaWeapon(AELDARI_WEAPONS.find(w=>w.name==="Дротик с Силовым Лезвием")));
  const drug=(drugCategory,isActive=true,isAfterEffect=false)=>({type:"drug",system:{drugCategory,activeEffect:{isActive,isAfterEffect}}});
  const actor={items:[drug("poison"),drug("narcotic"),drug("narcotic",false),drug("narcotic",true,true),drug("stimulant"),drug("medicine")]};
  assert.equal(arenaDrugs(actor),2);
  assert.deepEqual(arenaDamage(1,8,2,5),{spent:4,healed:2,result:5,penalty:-4});
  assert.deepEqual(arenaDamage(9,8,2,10),{spent:1,healed:0,result:10,penalty:0});
  assert.deepEqual(arenaDamage(5,2,2,5),{spent:0,healed:0,result:5,penalty:0});
  assert.deepEqual(arenaDamage(2,-3,2,5),{spent:0,healed:0,result:2,penalty:0});
});

test("Оплата проходит единожды после щита. Штраф действует на три проверки до следующего раунда",async t=>{
  const prior=globalThis.game;
  t.after(()=>{globalThis.game=prior;});
  const weapon={type:"weapon",name:"Клинок",id:"w",system:{weaponType:"primitive",drukhari:true}};
  const {actor}=mock([],[
    weapon,{type:"trait",name:"Gladiators of Commoragh / Гладиаторы Комморага",id:"a"},
    ...[1,2,3,4].map(()=>({type:"drug",system:{drugCategory:"narcotic",activeEffect:{isActive:true}}}))
  ]);
  const hit={id:"Actor.test:1234567890123456",round:"c/1",total:16,dice:[{roll:4,faces:10,threshold:10}]};
  const attack={actorUuid:actor.uuid,itemId:"w",hit:true,arenaRolls:[hit]};
  const msg={id:"card",flags:{[ns]:{attack}}};
  globalThis.game={messages:{contents:[msg],get:()=>msg},combat:{id:"c",started:true,round:1}};
  const d=dmgFromDataset({arenaHit:hit.id,weaponName:"Клинок",damage:"16"});
  assert.equal(d.arenaHit,hit.id);
  const relay=message=>validateDamageRelay({userId:"gm",damageData:d},{users:new Map([["gm",{isGM:true}]]),actor,message});
  assert.equal(relay(msg).hits[0].arenaHit,hit.id);
  assert.equal(relay({}).hits[0].arenaHit,undefined);
  assert.equal(await queueArena(actor,arenaChoices(actor)[0],5),true);
  assert.equal(actor.system.wounds.value,20);
  assert.equal(pendingArena(actor,{...d,rawDamage:27},{}),null);
  const blocked=pendingArena(actor,d,{});
  await settleArena(actor,d,{},blocked,true);
  assert.equal(actor.system.wounds.value,20);
  assert.equal(arenaChoices(actor).length,0);
  for(const key of ["2","3"]){
    hit.id=d.arenaHit="Actor.test:123456789012345"+key;
    await queueArena(actor,arenaChoices(actor)[0],5);
    const preview=pendingArena(actor,d,{});
    const result=await Promise.all([settleArena(actor,d,{},preview,false),settleArena(actor,d,{},preview,false)]);
    assert.equal(result.filter(Boolean).length,1);
  }
  assert.equal(actor.system.wounds.value,14);
  assert.equal(arenaPenalty(actor),-8);
  for (const [charKey,skillKey] of [["ag",null],["ag","dodge"],["ws","parry"]]) {
    const rows=xenosTestMods(actor,{charKey,skillKey}).filter(r=>r.key==="xenos-arena");
    assert.deepEqual(rows.map(r=>r.mod),[-8]);
  }
  game.combat.round++;
  assert.equal(arenaPenalty(actor),0);
});

test("Орда и транспорт принимают только оплаченное усиление, пустотный щит и дефлектор его отменяют",async t=>{
  for(const name of ["game","fromUuidSync","ChatMessage","Roll","CONFIG"]) {
    const previous=globalThis[name];
    t.after(()=>{globalThis[name]=previous;});
  }
  const {actor}=mock([],[
    {type:"weapon",name:"Клинок",id:"w",system:{weaponType:"primitive",drukhari:true}},
    {type:"trait",name:"Gladiators of Commoragh",id:"a"}
  ]);
  const hit={round:"",total:16,dice:[{roll:4,faces:10,threshold:10}]};
  const attack={actorUuid:actor.uuid,itemId:"w",hit:true,arenaRolls:[hit]};
  const msg={id:"card",flags:{[ns]:{attack}}};
  globalThis.game={messages:{contents:[msg],get:()=>msg},settings:{get:()=>"publicroll"}};
  globalThis.fromUuidSync=()=>actor;
  globalThis.ChatMessage={create:async()=>{}};
  globalThis.CONFIG={sounds:{}};
  globalThis.Roll=class { async evaluate(){return {total:43};} };
  const prepare=async n=>{
    hit.id="Actor.test:123456789012345"+n;
    await queueArena(actor,arenaChoices(actor)[0],2);
    return {arenaHit:hit.id,weaponName:"Клинок",rawDamage:16};
  };
  const {actor:target}=mock();
  target.system={magnitude:{start:40,value:40},absorption:17};
  await applyDamageToHorde(target,await prepare(1));
  assert.equal(target.system.magnitude.value,39);
  const volley=await prepare(2);
  await applyVolleyToHorde(target,[volley,volley]);
  assert.equal(target.system.magnitude.value,38);
  assert.equal(actor.system.wounds.value,16);
  target.system={structure:{value:90},voidShields:{count:1,activeStructure:20},derived:{voidShieldsActive:1}};
  await applyDamageToVehicle(target,await prepare(3));
  assert.equal(target.system.structure.value,90);
  assert.equal(actor.system.wounds.value,16);
  target.system.derived={deflector:60};
  await applyDamageToVehicle(target,await prepare(4));
  assert.equal(target.system.structure.value,90);
  assert.equal(actor.system.wounds.value,16);
  target.system.derived.deflector=30;
  await applyDamageToVehicle(target,await prepare(5));
  assert.equal(target.system.structure.value,72);
  assert.equal(actor.system.wounds.value,14);
});
