import test from "node:test";
import assert from "node:assert/strict";
import { storesFor, magazineFor, plasmaCost, voyagePlan, spendCharges, transferStock } from "../module/helpers/void-stores.mjs";
import { routeProfile, routeNavigation, rollRoute, encounterMod, jumpTime, chartRoute, fatigueCost,
  exitCheck, transit, yardPlan, serviceMod, encounterCount, warpQuantity, shipWarpProfile } from "../module/helpers/void-voyage.mjs";
import { spendShields, formationStats, targetDefence, watchReset, startOfTurnCosts, massedFire, npcOrders } from "../module/combat/void-watch.mjs";
import { resolveShipWeaponProperties } from "../module/combat/void-combat.mjs";
import { consoleForms, executeLog } from "../module/sheets/ship/void-console.mjs";
import { executeCourse, orbitShip } from "../module/apps/sector-fleet.mjs";
import { torpedoProfile } from "../module/constants/ship-combat.mjs";

function update(doc,values) {
  for (const [key,v] of Object.entries(values)) {
    const path = key.split("."), field = path.pop();
    const parent = path.reduce((o,k)=>o[k]??={},doc);
    if (field.startsWith("-=")) delete parent[field.slice(2)];
    else parent[field] = v;
  }
}
function makeShip() {
  const items = [];
  items.get = id=>items.find(x=>x.id===id);
  const a = { id:"ship",type:"ship",name:"Горизонт",isOwner:true,items,
    system:{ shipType:"cruiser",crew:{population:100,morale:82,rating:40},
      derived:{people:50000,cpMax:100,chars:{voidShields:3,armour:15},headwayLoaded:5,armourByArc:{prow:19}},
      supplies:{value:6},voidStores:{} },
    async update(p) { update(this,p); },
    async updateEmbeddedDocuments(type,list) { for(const p of list) update(this.items.get(p._id),p); },
    async createEmbeddedDocuments(type,list) { for(const p of list) this.items.push({id:"cargo"+this.items.length,...p}); }
  };
  return a;
}
const gun = (id,name,wType="macrobattery")=>({id,name,type:"component",async update(p){update(this,p);},system:{quality:"common",kind:"weapon",weapon:{wType,strength:4,magazine:20},shipProps:[]}});
const cargo = (id,cargoType,quantity=1)=>({id,type:"cargo",system:{cargoType,quantity,lc:1}});

test("Плазма — тяжёлые классы, автономность, резерв, расход в бою и длинном переходе",()=>{
  const a=makeShip(), s=a.system;
  s.shipType="grandCruiser"; s.derived.fuelReserve=300;
  const st=storesFor(a);
  assert.equal(st.fuel,6300);
  assert.equal(plasmaCost(st,"warp",12),54);
  assert.equal(plasmaCost(st,"hard",5),16);
  assert.equal(plasmaCost({...st,hungry:true},"cruise",4),16);
  assert.equal(plasmaCost({...st,self:true},"orbit",120),0);
  s.voidStores={combatId:"fight",combatTurns:9,overdrive:1};
  assert.equal(startOfTurnCosts(a,"fight").fuel,6292);
  s.voidStores.plasma=0;
  assert.equal(storesFor(a).fuel,0);
  assert.equal(voyagePlan(a,{fuel:5}).missing,5);
});

test("Провиант — экипаж и пассажиры, пайки, урожай, голод, расход из трюма",()=>{
  const a=makeShip(), s=a.system;
  s.passengersAboard=1;
  s.derived.harvest=1;
  assert.equal(storesFor(a).monthlyUse,11);
  assert.equal(storesFor(a).foodMax,60);
  assert.equal(voyagePlan(a,{months:2}).food,40);
  const q = voyagePlan(a,{months:1,ration:true});
  assert.equal(q.food,55);
  assert.equal(q.patch["system.crew.morale"],80);
  s.supplies.value=0;
  s.derived.harvest=0;
  assert.equal(voyagePlan(a,{hungerDays:4}).patch["system.crew.population"],96);
  const c=cargo("box","provisions",20);
  a.items.push(c);
  const p=voyagePlan(a,{months:1});
  assert.equal(p.hungry,0);
  assert.equal(p.changes[0]["system.quantity"],9);
});

test("Крюйт-камеры: модель, 50 зарядов, глубокий погреб, перенос плазмы без создания лишних тунов", async()=>{
  const a=makeShip(), m=gun("m","Батарея"), p=gun("p","Плазменное орудие"), l=gun("l","Лэнс","lance");
  a.items.push(m,p,l,cargo("load","shells"),cargo("cell","plasma"));
  a.system.derived.deepGunRoom=2;
  assert.equal(magazineFor(l,a),null);
  assert.equal(magazineFor(m,a).max,68);
  assert.equal(magazineFor(gun("nova","Нова","nova"),a).max,22);
  assert.equal(await spendCharges(a,[{id:"p",count:50},{id:"m",count:69}]),false);
  assert.equal(magazineFor(p,a).value,68);
  assert.deepEqual(await Promise.all([spendCharges(a,[{id:"p",count:50}]),spendCharges(a,[{id:"p",count:25}])]),[true,false]);
  assert.equal((await transferStock(a,"cell","p",42)).qty,42);
  a.system.voidStores.plasma=0;
  assert.equal((await transferStock(a,"cell","plasma",100)).qty,16);
  assert.equal((await transferStock(a,"plasma","p",50)).qty,8);
  assert.equal(a.system.voidStores.plasma,0);
  assert.equal(magazineFor(p,a).value,68);
  assert.equal(a.items.get("cell").system.quantity,0);
  assert.equal(await spendCharges(a,[{id:"m",count:60}]),true);
  assert.equal((await transferStock(a,"load","m",60)).qty,50);
  await assert.rejects(transferStock(a,"p","m",10),/Несовместимые/);
});

test("Боевые свойства, направленные щиты, одно списание за карточку и половина на СХ",async()=>{
  const a=makeShip(), g=gun("a","Тест");
  g.system.shipProps=[{key:"vapourisation"},{key:"chainReaction",rating:3},{key:"effectiveRange",rating:5,scope:"1d10+2"}];
  const p=resolveShipWeaponProperties(g,a);
  assert.equal(p.chainReactionTargets,4);
  assert.equal(p.effective.scope,"1d10+2");
  assert.equal(targetDefence(a,"prow").armour,19);
  assert.equal(targetDefence(a,"stern").armour,15);
  a.system.voidStores={shieldFace:"prow",reinforced:true};
  assert.equal(targetDefence(a,"side").vs,0);
  assert.deepEqual(await spendShields(a,4,"card1","prow"),{used:3,down:true});
  assert.equal((await spendShields(a,4,"card1","prow")).repeat,true);
  const p1=watchReset(a,true);
  assert.equal(p1["system.voidStores.halfShields"],true);
  assert.equal(p1["system.voidStores.shieldSpent"],0);
  update(a,p1);
  assert.equal(watchReset(a,true)["system.voidStores.halfShields"],false);
  assert.equal(torpedoProfile("atomic","standard").hits,"1d5+4");
});

test("Строй через промежуточный корабль, единая атака и шесть групп приказов",()=>{
  const ps=[0,3,6].map((x,i)=>({x,mn:20-i*5,cr:50-i*10,dt:5+i*10}));
  assert.deepEqual(formationStats(ps,(a,b)=>Math.abs(a.x-b.x)),{connected:true,cr:30,mn:10,initiative:2});
  assert.equal(npcOrders(60).turns,1);
  assert.equal(npcOrders(20).sorties,1);
  const guns=Array(4).fill({strength:5,wType:"lance",range:5,distance:10});
  assert.equal(massedFire(guns).strength,8);
  assert.equal(massedFire(guns).bonus,30);
  assert.throws(()=>massedFire([...guns,{wType:"nova"}]));
});

test("Деканы, гравитация, спутник, HDW, порог встречи и банк верфи",()=>{
  const v={from:1,to:2,start:2,end:9,hdw:5};
  assert.equal(transit(v).angle,3);
  assert.equal(transit(v).distance,22);
  assert.equal(transit({...v,body:"gas",gravity:4}).days,3);
  assert.equal(transit({...v,from:4}).distance,70);
  assert.equal(transit({...v,moon:true}).days,0.1);
  assert.equal(transit({...v,station:true}).threshold,9);
  assert.equal(transit({...v,hard:-3}).failure,true);
  assert.equal(transit({...v,hard:4}).speed,7);
  const y=yardPlan({spc:30,sp:20,rarity:0,rarityMod:-10,easy:20,skill:50,workers:10,yard:15});
  assert.deepEqual(y,{required:375,monthly:45,months:9,event:"1d10"});
  const a=makeShip();
  a.items.push({type:"component",system:{shipProps:[{key:"xenotech"},{key:"archeotech"}]}});
  assert.equal(serviceMod(a,30),0);
});

test("Признаки пути — уникальность, пределы, Освещённость, классы, буксировка и состояние Геллера", async()=>{
  const rolls=[6,1,1,6,9,1,1,72];
  const r=await rollRoute(async()=>rolls.shift(),2);
  assert.deepEqual(r.features,["echo","resonant"]);
  assert.equal(routeProfile({...r,knowledge:4}).nav,40);
  assert.equal(routeProfile({...r,knowledge:4,survey:10}).first,-10);
  assert.equal(routeProfile({...r,category:9}).repeat,null);
  assert.equal(routeNavigation({...r,ships:2,helpers:9,classes:3,tow:1,drives:1}),0);
  assert.equal(encounterMod({route:r,badOmens:true,gellar:"off",unconscious:2}),100);
  assert.equal(routeNavigation({...r,guide:"daemon"},true),-10);
  assert.equal(encounterCount(4),1);
  assert.equal(encounterCount(36),7);
  assert.equal(encounterCount(11,3),3);
  assert.equal(warpQuantity(5,{value:"/2"}),3);
  const a=makeShip();
  a.items.push({type:"component",system:{kind:"gellar",status:"damaged"}});
  assert.equal(shipWarpProfile(a).gellar,"damaged");
  assert.deepEqual(fatigueCost({days:32,tests:[1,-1],route:{guide:"psy"}}),{fatigue:6,corruption:3});
});

test("Выход: успешный, вслепую, ранний, неверная оценка и задержки, Стремнина, 2 рейса до карты",()=>{
  assert.equal(exitCheck({estimate:1,beacon:true}).exact,true);
  assert.equal(exitCheck({estimate:1,beacon:false}).shift,40);
  assert.equal(exitCheck({estimate:2,beacon:true,duration:20,extraDays:1}).shift,40);
  assert.equal(exitCheck({estimate:3,beacon:false}).shift,0);
  assert.equal(exitCheck({estimate:4,beacon:false}).shift,40);
  assert.equal(exitCheck({urgent:true}).shift,40);
  assert.equal(exitCheck({blind:true}).shift,75);
  assert.equal(jumpTime(9,-1,{features:["swift"]}).days,5);
  assert.equal(jumpTime(9,4,{},true).days,36);
  const leg={days:10,degrees:[3,2],lore:1,trade:1};
  const first=chartRoute(leg),second=chartRoute({...leg,previous:first.points});
  assert.equal(first.opened,false);
  assert.equal(second.opened,true);
  assert.equal(chartRoute({...leg,lore:-1}).points,1);
  assert.equal(chartRoute({...leg,route:{category:8}}).recordable,false);
});

function setGame(a) {
  const messages=[],hours=[];
  globalThis.Roll=class {constructor(f){this.formula=f;} async evaluate(){this.total=this.formula==="1d100"?11:2;return this;}};
  globalThis.game={ actors:new Map([[a.id,a]]),user:{isGM:true},time:{advance:async n=>hours.push(n/3600)},settings:{get:()=>null}};
  globalThis.ui={notifications:{warn:()=>{}}};
  globalThis.foundry={utils:{randomID:()=>"stub"}};
  globalThis.ChatMessage={create:async p=>messages.push(p),getWhisperRecipients:()=>[{id:"gm"}]};
  return {messages,hours};
}

test("Бортовой журнал: покупка, погрузка, отсутствие HTML в названии, ремонт",async()=>{
  const a=makeShip(),g=gun("G","<Тест>"),sheet={actor:a,_chat:async()=>{}};
  setGame(a);
  a.items.push(g);
  assert.ok(consoleForms(a).stores.includes("&lt;Тест&gt;"));
  await spendCharges(a,[{id:"G",count:50}]);
  await executeLog(sheet,"port",{stock:"shells",gun:"G",quality:"common",inf:60,mod:0,port:0});
  assert.equal(a.items[1].type,"cargo");
  await executeLog(sheet,"transfer",{source:a.items[1].id,target:g.id,qty:50});
  assert.equal(magazineFor(g,a).value,60);
  g.system.status="damaged";
  a.system.derived.hullIntegrityMax=45;
  a.system.hullIntegrity={value:31};
  await executeLog(sheet,"repair",{mode:"rough",node:g.id,skill:50,mod:0});
  assert.equal(g.system.quality,"poor");
  await executeLog(sheet,"repair",{mode:"mine",inf:50,mod:0});
  assert.equal(g.system.quality,"common");
  assert.equal(a.system.hullIntegrity.value,41);
});

test("Карта — перелёт со списанием топлива, дни мира и корабля, запрет прыжка на парах",async()=>{
  const a=makeShip(),env=setGame(a);
  const ctx={A:{ships:{ship:{sys:"A"}}},nodes:{A:{name:"A"},B:{name:"B"}},saveAtlas:async()=>{}};
  const sys={id:"A",name:"A",items:new Map([["p",{id:"p",name:"P",system:{bodyType:"planet",zone:"primaryBiosphere",orbitAngle:20}}]])};
  await orbitShip(ctx,a.id,sys,"p");
  assert.equal(a.system.voidStores.plasma,2930);
  assert.equal(env.hours[0],14*24+2);
  const plan={to:"B",legs:[{a:"A",b:"B",kind:"stable",formula:"1d5"}]};
  await executeCourse(ctx,a.id,plan);
  assert.equal(a.system.voidStores.plasma,2907);
  assert.equal(env.hours[1],8*12*24);
  assert.equal(env.messages.at(-1).whisper[0],"gm");
  a.system.voidStores.plasma=0;
  await executeCourse(ctx,a.id,plan);
  assert.equal(env.hours.length,2);
});
