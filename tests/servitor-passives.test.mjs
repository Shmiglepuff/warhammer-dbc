import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { resolveFearTest } from "../module/automation/combat/chat-actions/fear.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import { wireSuppressiveChatActions } from "../module/combat/tactical-geometry.mjs";
import { servitorAttackPenalty, hasServitorProgram, servitorTestMods, servitorWillBonus } from "../module/mechanicum/servitor-passives.mjs";

const NS = "warhammer-dbc";
const actor = (id, choices = {}) => ({
  type:"character", name:"A", uuid:"Actor.A", id:"A", items:[], isOwner:true,
  system:{
    characteristics:{wp:{total:30,bonus:3}, t:{bonus:4}},
    absorption:{toughnessBonus:4,armorOnly:{body:6}},
    conditions:{}
  },
  flags:{[NS]:{servitor:{base:id.split("-")[0],ids:[id],choices}}}
});
function mock(t, overrides) {
  for (const [k,v] of Object.entries(overrides)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,k,old) : delete globalThis[k]);
  }
}
const priest = () => ({ id:"P",uuid:"Actor.P",system:{isTechpriest:true},flags:{[NS]:{minions:[{uuid:"Actor.A"}]}} });

test("Инсендио (§985) удваивает полное поглощение только E(Fl), после Pen и с учётом обхода брони", () => {
  const subject = actor("armed-incendio");
  const incoming = {rawDamage:30, damageType:"energy", subtype:"Fl", penetration:2};
  const calc = change => calculateDamageAbsorption(subject,{...incoming,...change});
  assert.equal(calc({}).totalAbsorption,16);
  assert.equal(calc({}).netDamage,14);
  assert.equal(calc({ignoreArmor:true}).totalAbsorption,8);
  assert.equal(calc({unsoakable:true}).totalAbsorption,0);
  assert.equal(calc({subtype:"El"}).totalAbsorption,8);
  assert.equal(calc({damageType:"impact"}).totalAbsorption,8);
  const guard = actor("labor-munitorum-guard",{guardProgram:"armed-incendio"});
  assert.equal(calculateDamageAbsorption(guard,incoming).totalAbsorption,16);
  const stale = actor("labor-loaded",{guardProgram:"armed-incendio"});
  assert.equal(hasServitorProgram(stale,"armed-incendio"),false);
  assert.equal(calculateDamageAbsorption(actor("cherub-swarm"),incoming).totalAbsorption,40);
});

test("Командование (§947) учитывает хозяина, приоритет отряда и UUID отдельного токена", async t => {
  const servo = actor("armed-pugnis");
  const commander = priest();
  const opts = {fearRating:2,rollFn:()=>20,silent:true};
  const regular = await resolveFearTest(servo,opts);
  mock(t,{game:{actors:[commander]}});
  assert.equal(servitorWillBonus(servo),20);
  assert.equal(servitorWillBonus(actor("labor-munitorum-guard")),0);
  assert.equal((await resolveFearTest(servo,opts)).threshold,regular.threshold+20);
  const squad = {commanderUuid:"Actor.P", members:[{actorId:"A",actorUuid:"Actor.A"}]};
  globalThis.game.settings = {get:(_,key) => key==="commandSquads" ? [squad] : undefined};
  mock(t,{foundry:{utils:{deepClone:structuredClone}}});
  squad.commandLost=true;
  assert.equal(servitorWillBonus(servo),0);
  squad.commandLost=false;
  commander.flags[NS].minions=[];
  assert.equal(servitorWillBonus(servo),20);
  commander.system.conditions={unconscious:true};
  assert.equal(servitorWillBonus(servo),0);
  commander.system.conditions={};
  servo.uuid = "Scene.S.Token.T.Actor.A";
  assert.equal(servitorWillBonus(servo),0);
});

test("Полностью лоботомированный Катафрон (§1062) не делает бросков Страха, Шока и Подавления",async t=>{
  const subject = actor("armed-kataphron-breacher",{kataphronLobotomy:"yes"});
  const fear = await resolveFearTest(subject,{fearRating:4,rollFn:()=>assert.fail("Лишний бросок"),silent:true});
  assert.equal(fear.success,true);
  assert.equal(fear.roll,null);
  assert.equal(fear.shockRoll,null);

  let hook,click;
  const messages=[];
  const btn = {dataset:{targetActorUuid:subject.uuid}, addEventListener:(_,fn)=>{click=fn;}};
  mock(t,{
    Hooks:{on:(_,fn)=>{hook=fn;}},
    ChatMessage:{create:data=>messages.push(data)},
    fromUuid:async()=>subject,
    Roll:class {constructor(){assert.fail("Не нужен бросок Подавления");}}
  });
  wireSuppressiveChatActions();
  hook({}, {querySelectorAll:()=>[btn]});
  await click({preventDefault(){}});
  assert.equal(btn.disabled,false);
  assert.match(messages[0].content,/иммунитет к Подавлению/);
});

test("Класс X и Йотун снимают многокруговое Оглушение в конце хода (§1058)",async t=>{
  const messages=[];
  mock(t,{game:{settings:{get:()=>undefined}}, ChatMessage:{getSpeaker:()=>({}),create:msg=>messages.push(msg)}});
  for (const id of ["armed-x","armed-jotunn","armed-herakles"]) {
    const s=actor(id);
    s.system.conditions={stunned:true,stunnedRounds:4};
    const changes={};
    s.update=async patch=>Object.assign(changes,patch);
    await endOfTurn(s);
    assert.equal(changes["system.conditions.stunnedRounds"],id==="armed-herakles" ? 3 : 0);
    if (id!=="armed-herakles") assert.equal(changes["system.conditions.stunned"],false);
  }
  assert.equal(messages.length,3);
});

test("R-VR (§1722, Корбук стр. 32) предлагает условный +30 к WS против Вольта",()=>{
  const mastiff=actor("mastiff-rvr");
  const [mod]=servitorTestMods(mastiff,{charKey:"ws"});
  assert.equal(mod.mod,30);
  assert.equal(mod.auto,false);
  assert.deepEqual(servitorTestMods(mastiff,{charKey:"ws",skillKey:"parry"}),[]);
  assert.equal(servitorTestMods(actor("armed-x"),{charKey:"ag"})[0].mod,-20);
});

test("Класс X и Йотун (§1058) получают −10 только на неподходящее оружие", () => {
  for (const id of ["armed-x","armed-jotunn"]) {
    const subject = actor(id);
    const gun = {name:"Автопушка",system:{weaponType:"solid",weaponProps:[{key:"hefty"}]}};
    assert.equal(servitorAttackPenalty(subject,gun),-10);
    assert.equal(servitorAttackPenalty(actor("armed-pugnis"),gun),0);
    gun.system.weaponProps.push({key:"ogryned"});
    assert.equal(servitorAttackPenalty(subject,gun),0);
    assert.equal(servitorAttackPenalty(subject,{system:{weaponType:"grenade"}}),0);
    assert.equal(servitorAttackPenalty(subject,{name:"Fists / Кулаки Сервитора",system:{weaponClass:"melee"}}),0);
  }
});
