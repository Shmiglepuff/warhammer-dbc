import test from 'node:test';
import assert from 'node:assert/strict';
import { chaosRules, hasChaosRule } from '../module/elite/chaos-rules.mjs';
import { collectItemSkillBonuses } from '../module/combat/armor-mods.mjs';
import { collectTwoWeaponPairs,calcTwoWeaponPenalty,canQuickDraw,reloadActionCost } from '../module/automation/combat/two-weapon/rules.mjs';
import { weaponEffectiveBalance } from '../module/constants/combat.mjs';
import { applyCriticalEffects } from '../module/combat/crit-fx.mjs';
import { skillAffinityCat } from '../module/constants/advancement.mjs';
import { SKILLS_DEF } from '../module/constants/skills.mjs';
import { skillCatFor } from '../module/sheets/helpers/skill-affinity.mjs';
import { getCommandModifiers } from '../module/combat/command/store.mjs';
import { rollShortCommand,rollDetailedCommand,rollBriefing,spendBriefingCharge } from '../module/combat/command/actions.mjs';

const rule=(name,type="talent")=>({name:chaosRules[name]??name,type,system:{}});
const actor=(...items)=>({id:"a",system:{conditions:{}},items});
const weapon=(id,weaponClass,extra={})=>({id,name:id,type:'weapon',system:{equipped:true,weaponClass,...extra}});
test('Lernean retains positive armour but no immunity to weapon stealth penalties',()=>{
  const a=actor({name:"Mk III",type:"armor",system:{equipped:true,properties:["stealthed","heavy"]}},
    weapon("sword","melee"),{type:"weaponMod",system:{installedOn:"sword",effects:{stealthPenalty:-20}}});
  const bonus=()=>collectItemSkillBonuses(a,{skillKey:'stealth'}).flatBonus;
  assert.equal(bonus(),-30);
  a.items.push(rule("lernaean"));
  assert.equal(bonus(),-10);
  a.items.at(-1).system.disabled=true;
  assert.equal(bonus(),-30);
});
test('Shadow of Vengeance applies identical categories to both cost paths',()=>{
  const a=actor(rule("shadowVengeance","trait"));
  for(const [skillKey,cat] of Object.entries({inquiry:'ally',interrogate:'ally',stealth:'ally',security:'ally',acrobatics:'neutral',dodge:'neutral'})){
    assert.equal(skillAffinityCat([],new Set(),"enemy",a,{skillKey}),cat);
    assert.equal(skillCatFor(a,SKILLS_DEF[skillKey],null,skillKey).cat,cat);
  }
  assert.equal(skillAffinityCat([],new Set(),"enemy",a,{skillKey:"charm"}),"enemy");
});
test('Potence allows dual use only in the selected grip and fixes balance',()=>{
  const w=weapon('blade','melee',{balance:1,grips:"2р",twoHanded:true});
  const a=actor(rule("potence"),w);
  w.parent=a;
  w.flags={'warhammer-dbc':{potence:true,hudGrip:'2р'}};
  assert.equal(weaponEffectiveBalance(w,{balanceMod:2}),-2);
  assert.deepEqual(collectTwoWeaponPairs(a).oneHanded,[w]);
  a.items[0].system.disabled=true;
  assert.equal(weaponEffectiveBalance(w),1);
  assert.deepEqual(collectTwoWeaponPairs(a).oneHanded,[]);
});
test('Outgun and Lightning Fingers allow different interactions without changing weapon classes',()=>{
  const gun=weapon("gun","basic"),side=weapon("side","pistol",{rigComfort:"veryAwkward"});
  const a=actor(gun,side,rule("Gunslinger"),rule("Quick Draw"));
  assert.equal(canQuickDraw(a,side).allowed,false);
  assert.equal(collectTwoWeaponPairs(a).oneHanded.length,1);
  a.items.push(rule("outgun"),rule("fingers"));
  assert.equal(canQuickDraw(a,side).allowed,true);
  assert.equal(collectTwoWeaponPairs(a).oneHanded.length,2);
  assert.ok(calcTwoWeaponPenalty(a,gun,side).matchedTalents.includes("Gunslinger (+10)"));
  assert.equal(gun.system.weaponClass,"basic");
});
test('Ordinator needs both installed mechadendrites and ignores critical knockdowns only',async()=>{
  const gun=weapon('gun','basic',{reload:'3'});
  const a=actor(rule("ordinator"),rule("Technical Mechadendrite","implant"),gun);
  assert.equal(reloadActionCost(gun,a).effectiveHalfActions,6);
  a.items.push(rule("Manipulator Mechadendrite","implant"));
  assert.equal(reloadActionCost(gun,a).effectiveHalfActions,4);
  a.items.push(rule("Rapid Reload"));
  assert.equal(reloadActionCost(gun,a).effectiveHalfActions,2);
  globalThis.game={settings:{get:()=>true}};
  try{
    a.update=async changes=>{a.last=changes};
    const crit=await applyCriticalEffects(a,"Сбит с ног. Кровотечение.");
    assert.match(crit.html,/Ординатор/);
    assert.equal(a.last["system.conditions.prone"],undefined);
    assert.equal(a.last["system.conditions.bleeding"],true);
  }finally{delete globalThis.game;}
});
test('Moritat rejects orders but can still grant presence',async()=>{
  const a=actor(rule("moritat","trait")),b={...actor(),id:"b"};
  const sq={id:"mock",commanderId:a.id,role:'commander',members:[a,b].map(x=>({actorId:x.id})),presenceActive:true,briefingCharges:1};
  globalThis.game={user:{isGM:true},actors:new Map([["a",a],["b",b]]),settings:{get:()=>[sq]}};
  globalThis.foundry={utils:{deepClone:structuredClone}};
  try{
    assert.ok(hasChaosRule(a,"moritat"));
    assert.equal(getCommandModifiers(a).presence.active,false);
    assert.equal(getCommandModifiers(b).presence.active,true);
    for(const f of [rollShortCommand,rollDetailedCommand,rollBriefing])assert.equal(await f("mock"),null);
    assert.equal(await spendBriefingCharge("mock"),false);
  }finally{delete globalThis.game;delete globalThis.foundry;}
});
