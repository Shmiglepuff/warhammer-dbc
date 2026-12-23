import test from "node:test";
import assert from "node:assert/strict";
import { NAVIGATOR_HOUSES, NAVIGATOR_MUTATIONS, navigatorMutationForRoll } from "../module/constants/navigator-houses.mjs";
import { NAVIGATOR_POWER_LIBRARY } from "../module/constants/navigator-powers.mjs";
import { SUBRACE_DATA } from "../module/constants/races.mjs";
import { PowersCreationMixin } from "../module/sheets/character/creation/powers.mjs";
import { navigatorPhenomenaImmune, navigatorBlockingPower, navigatorFatigue, navigatorTest, navigatorSustainUpdates, navigatorProximity, specializedGazeBonus } from "../module/helpers/navigator.mjs";
import { PowerMixin } from "../module/sheets/character/powers.mjs";
import { applyNavigatorPowersContext } from "../module/sheets/helpers/powers.mjs";
import { chooseNavigatorMutation, useNavigatorMutationTable } from "../module/sheets/character/navigator-mutations.mjs";
import { WhDialog } from "../module/helpers/dialog.mjs";
test("Навигатор · стоимость, Лоцман, начальные силы и бонус Таящегося Дома при пустом паке", async () => {
  const sub = SUBRACE_DATA.navigator;
  assert.equal(sub.cost,750);
  assert.ok(sub.talents.includes("Lodesman"));
  assert.equal(NAVIGATOR_POWER_LIBRARY.length,25);
  const sheet = new PowersCreationMixin();
  const house = NAVIGATOR_HOUSES.shrouded;
  const names = [...sub.navigatorPowers,...house.navigatorPowers];
  sheet.actor = {items:[], createEmbeddedDocuments:async (_,data) => {
    for(const item of data) {
      item.getFlag = (ns,key)=>item.flags[ns][key];
      sheet.actor.items.push(item);
    }
    return data;
  }};
  const before = globalThis.game;
  try {
    globalThis.game = {packs:new Map()};
    const grant = ()=>sheet._grantCreationNavigatorPowers(names,house.name,house.navigatorPowerTestMods);
    assert.equal(await grant(),2);
    assert.equal(await grant(),0);
    assert.deepEqual(sheet.actor.items.map(i=>[i.system.xpCost,i.system.testMod]), [[0,0],[0,10]]);
    assert.equal(NAVIGATOR_POWER_LIBRARY.find(p=>p.name===names[1]).system.xpCost,150);
  } finally { globalThis.game = before; }
});

test("Навигатор · все границы 1d100 и переброс совпавших и запрещённых мутаций", async () => {
  assert.equal(NAVIGATOR_MUTATIONS.length,13);
  assert.equal(Object.keys(NAVIGATOR_HOUSES).length,4);
  for(let roll=1; roll<=100; roll++) {
    assert.equal(NAVIGATOR_MUTATIONS.filter(m=>m.min<=roll && roll<=m.max).length,1);
    assert.ok(navigatorMutationForRoll(roll));
  }
  const sheet = new PowersCreationMixin();
  sheet.actor = {items:[{type:"mutation",name:"Раздутое тело",getFlag:()=>null}],getFlag:()=>null};
  const rolls = [16,56,65,66,66,100];
  const chosen = [];
  sheet._rollWoundsFormula = async ()=>rolls.shift();
  sheet._grantCreationNavigatorMutation = async m=>{ chosen.push(m.key);return {created:true,traits:0}; };
  const result = await sheet._grantCreationNavigatorHouse({...NAVIGATOR_HOUSES.outcast,corruption:null});
  assert.equal(result.mutations,2);
  assert.deepEqual(chosen,["webbedDigits","frighteningAura"]);
});

const power = prefix => structuredClone(NAVIGATOR_POWER_LIBRARY.find(p=>p.name.startsWith(prefix)));

test("Сканирование эфира · Psyniscience(P) −10, единый порог карточки и броска", () => {
  const scanner = power("Scanning the Aether");
  const system = {characteristics:{per:{total:42}},skills:{psyniscience:{rank:"veteran",total:62}}};
  assert.equal(navigatorTest(system,scanner).threshold,52);
  assert.equal(navigatorTest(system,power("Tracks in the Stars"),-30).threshold,12);
  const context = {};
  applyNavigatorPowersContext(context,system,[scanner]);
  assert.equal(context.navigatorPowers[0].threshold,52);
  assert.match(context.navigatorPowers[0].testLabel,/Psyniscience/);
  const gaze = power("Gaze into the Abyss");
  gaze.flags = {"warhammer-dbc":{creationNavigatorGrant:{testMod:10}}};
  assert.equal(navigatorTest(system,gaze).threshold,52);
  gaze.system.testMod = 10;
  assert.equal(navigatorTest(system,gaze).threshold,52);
});

test("С. 155 · свободное поддержание совместимо, обычное блокирует другую силу", () => {
  const free = NAVIGATOR_POWER_LIBRARY.filter(p=>p.system.sustainable);
  assert.equal(free.length,9);
  assert.ok(free.every(p=>p.system.freeSustain));
  const a = power("Void Watcher"), b = power("Analyze Reflections");
  a.id="a"; b.id="b"; a.system.isSustained=true;
  const items = [a,b];
  assert.deepEqual(navigatorSustainUpdates(items,"b",true),[{_id:"b","system.isSustained":true}]);
  assert.equal(navigatorBlockingPower(items,"b"),undefined);
  a.system.freeSustain = false;
  assert.equal(navigatorBlockingPower(items,"b"),a);
  assert.deepEqual(navigatorSustainUpdates(items,"b",true),[]);
  assert.deepEqual(navigatorSustainUpdates(items,"a",false),[{_id:"a","system.isSustained":false}]);
});

test("Таланты навигатора · сдвиг ±Inf.b., повторное d100, выбор таблицы, специализация +10", async () => {
  const actor = {
    items:[{type:"talent",name:"Changing Destiny and Genes"}],
    system:{characteristics:{inf:{bonus:3}},subrace:"navigator"}
  };
  const draws = [61,16,15,44];
  const before = WhDialog.prompt;
  try {
    let labels;
    WhDialog.prompt = async opts=>{ labels=opts.content;return "2"; };
    const result = await chooseNavigatorMutation(actor,new Set(["bloatedBody"]),async ()=>draws.shift());
    assert.match(labels,/Изменяя судьбу и гены/u);
    assert.deepEqual(result.attempts,[61,16,15,44]);
    assert.equal(result.mutation.key,"blackEyes");
    assert.equal(result.roll,46);
    assert.equal(await useNavigatorMutationTable(actor),true);
    actor.items.push({type:"talent",name:"The Eye that has Seen"});
    WhDialog.prompt = async ()=>"common";
    assert.equal(await useNavigatorMutationTable(actor),false);
  } finally { WhDialog.prompt=before; }
  actor.items.push({type:"talent",name:"A Gaze that Pierces the Soul",system:{specialization:"Немигающий взор"}});
  assert.equal(specializedGazeBonus(actor.items,power("The Lidless Stare")),10);
  assert.equal(specializedGazeBonus(actor.items,power("Void Watcher")),0);
});

test("Применение Немигающего взора · Усталость, автоуспех за Очко Бесчестия, бросок урона", async () => {
  const sheet = new PowerMixin();
  sheet.actor = {name:"Навигатор",type:"character",items:[],system:{
    fate:{value:1,max:1},characteristics:{wp:{total:45,bonus:4},int:{total:36,bonus:3}}
  }};
  let fatigue = 0;
  sheet._getFatiguePenalty=()=>0;
  sheet._addFatigue=async n=>{fatigue+=n;};
  sheet._ipChange=async n=>{sheet.actor.system.fate.value+=n;};
  const item = power("The Lidless Stare");
  assert.equal(navigatorFatigue(item,false,1),1);
  assert.equal(navigatorFatigue(item,false,2),2);
  const old = Object.fromEntries(["game","ChatMessage","CONFIG","Roll"].map(k=>[k,globalThis[k]]));
  const prompt = WhDialog.prompt;
  const messages = [], rolls = [];
  try {
    Object.assign(globalThis,{
      game:{},CONFIG:{sounds:{}},ChatMessage:{getSpeaker:()=>({}),create:async m=>messages.push(m)},
      Roll:class {
        constructor(formula) {rolls.push(formula);this.total=formula==="1d100"?87:9;}
        async evaluate(){return this;}
        async render(){return "";}
      }
    });
    await sheet._activateNavigatorPower(item);
    assert.equal(fatigue,2);
    sheet.actor.items.push({type:"talent",name:"Proximity to the Warp"});
    assert.equal(navigatorProximity(sheet.actor),3);
    WhDialog.prompt = async ()=>"spend";
    await sheet._activateNavigatorPower(item);
    assert.equal(fatigue,3);
    assert.deepEqual(rolls,["1d100","1d10+4"]);
    assert.equal(sheet.actor.system.fate.value,0);
    assert.equal(navigatorProximity(sheet.actor),null);
    assert.match(messages[1].content,/Успех — 3/u);
  } finally { Object.assign(globalThis,old); WhDialog.prompt=prompt; }
});

test("Ген Навигатора · Порча от Феноменов и отдельный Прорыв", () => {
  const prior = {system:{},items:[{type:"trait",name:"Navigator’s Gen / Ген Навигатора"}]};
  assert.equal(navigatorPhenomenaImmune(prior,false),true);
  assert.equal(navigatorPhenomenaImmune(prior,true),false);
  assert.equal(navigatorPhenomenaImmune({system:{subrace:"navigator"}},false),true);
  assert.equal(navigatorPhenomenaImmune({system:{subrace:"mutant"}},false),false);
});
