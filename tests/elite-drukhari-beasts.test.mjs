import test from "node:test";
import assert from "node:assert/strict";
import { DRUKHARI_BESTIARY } from "../module/constants/drukhari-bestiary.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { qualityEffects } from "../module/constants/quality.mjs";
import { prepareCharacterData } from "../module/data/derived/character/index.mjs";
import { animal } from "../module/elite/xenos-workshop.mjs";
import { isBeastMask, protectedBySlaanesh } from "../module/elite/beast-rules.mjs";
import { beastAttack, recordPackAttack, clearLostSight } from "../module/elite/beast-pack.mjs";
import { beastMindControl, beastMorale, subjugationRequirement } from "../module/elite/beast-context.mjs";
import { maskEligibility, rerollable } from "../module/elite/beast-mask.mjs";
import { contestChoices,contestPresets } from "../module/elite/contest-rules.mjs";
import { collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import { drukhariBeastPlan, refreshDrukhariBeasts } from "../module/seed/drukhari-beasts-fix.mjs";
import { getEffectiveMinionTraits, evaluateExoditeBeastMinions } from "../module/automation/apps/minions/rules.mjs";

const ns="warhammer-dbc";
const trait=name=>({type:"trait",name,system:{}});
const actor=(id,...items)=>({id,uuid:"Actor."+id,isOwner:true,type:"character",items,system:{characteristics:{per:{total:70,bonus:7},wp:{total:30,bonus:3}},conditions:{}},flags:{[ns]:{}},getFlag(n,k){return this.flags[n]?.[k];}});
const mask=()=>structuredClone(GEAR_LIBRARY.find(isBeastMask));
const master=()=>actor("master",trait("Beast Master / Мастер Зверей"),mask());
const link=a=>({uuid:a.uuid,role:"beast"});
test("Compendium repair only changes stock fields and does not add equivalent traits",async()=>{
  const [bird,,fiend,,barghesi]=DRUKHARI_BESTIARY;
  const copy=p=>({type:"character",name:p.name,system:structuredClone(p.system),
    items:p.kit.filter(i=>i.inline).map((i,n)=>({...structuredClone(i.inline),id:String(n)}))});
  const edited=copy(fiend);
  edited.system.notes="Заметка игрока";
  edited.items[0].system.damage="2d10+8";
  edited.items[1].system.damage="1d10";
  edited.items[1].system.penetration=10;
  const changes=drukhariBeastPlan(edited);
  assert.deepEqual(changes.update,[{_id:"1","system.damage":"1d10+4"}]);
  assert.deepEqual(changes.patch,{});
  const old=copy(barghesi);
  old.items=old.items.filter(i=>!i.name.startsWith("Fear") && !i.name.startsWith("Bestial"));
  old.items.push(trait("Fear (4)"));
  const plan=drukhariBeastPlan(old);
  assert.deepEqual(plan.add.map(i=>i.name),["Bestial / Звериный"]);
  old.items.push(...plan.add);
  assert.equal(drukhariBeastPlan(old),null);
  const x=copy(bird);
  x.folder={name:"Чужая папка"};
  x.flags={[ns]:{setupDone:true}};
  x.system.size=-1;
  const pack={collection:"warhammer-dbc.bestiary",getIndex:async()=>[{_id:"1",name:x.name}],getDocument:async()=>x};
  assert.equal(await refreshDrukhariBeasts(pack),0);
  x.folder.name=bird.folder;
  x.flags[ns].setupDone=false;
  x.items=x.items.filter(i=>!i.name.startsWith("Pack Hunters"));
  assert.equal(await refreshDrukhariBeasts(pack),0);
  const swift=drukhariBeastPlan(x).add[0];
  assert.equal(swift.type,"talent");
  assert.match(swift.name,/Swift Attack/);
});
const profiles=DRUKHARI_BESTIARY.filter(p=>p.folder==="Звери Укротителя").map(p=>{
  const a=actor(p.name,...p.kit.filter(i=>i.inline).map(i=>structuredClone(i.inline)));
  a.name=p.name;
  a.system=structuredClone(p.system);
  prepareCharacterData(a);
  return a;
});

test("Book profiles use derived skills and a single Strength bonus",()=>{
  const [bird,spider,fiend,chimera,barghesi]=profiles;
  assert.deepEqual(profiles.map(a=>[a.system.sizeTotal,a.system.initiative]),[[0,9],[1,7],[1,4],[1,8],[1,9]]);
  assert.ok(DRUKHARI_BESTIARY[0].kit.some(i=>i.q?.includes("Swift Attack")));
  assert.equal(bird.system.skills.dodge.total,52);
  assert.equal(spider.system.characteristics.per.bonus,3);
  assert.ok(spider.items.find(i=>i.name.includes("Укус Адского")).system.weaponProps.some(p=>p.key==="independent"));
  assert.equal(fiend.system.skills.athletics.total,79);
  assert.equal(fiend.system.characteristics.s.bonus,11);
  for(const w of fiend.items.filter(i=>i.type==="weapon")) {
    assert.equal(w.system.damage,"1d10+4");
    assert.equal(w.system.penetration,4);
  }
  assert.equal(fiend.items.find(i=>i.name.startsWith("Deadly Natural")).system.rating,4);
  for(const [a,values] of [[chimera,{athletics:60,dodge:54,parry:45,acrobatics:74,survival:70,psyniscience:70}],
    [barghesi,{athletics:50,acrobatics:54,awareness:50,dodge:64,survival:50,parry:65}]]) {
    for(const [key,val] of Object.entries(values))assert.equal(a.system.skills[key].total,val,key);
  }
  for(const title of ["Bestial","Quadruped (1)","Fear (2)"]) assert.ok(barghesi.items.some(i=>i.name.startsWith(title)));
  for(const trained of [false,true]) assert.deepEqual(animal("khymera",trained),{tier:"Высший",rarity:trained?4:3});
});

test("Separate Beast Master and Exodite benefits, no duplicate minion or Fanatic",()=>{
  const a=master(),b=actor("pet",trait("Bestial"),trait("Stampede"));
  const state=()=>evaluateExoditeBeastMinions(a,[link(b),link(b),{uuid:b.id,role:"beast"}],[b]);
  assert.equal(state().activeBeasts,1);
  assert.equal(state().maxTrainableBeasts,21);
  assert.equal(state().extraBeastSlots,7);
  const names=()=>getEffectiveMinionTraits(a,b).traits.map(t=>t.name);
  assert.deepEqual(names(),["Stampede","Fanatic / Фанатик"]);
  a.flags[ns].beastFanaticOff=true;
  assert.deepEqual(names(),["Stampede"]);
  a.system.race="exodite";
  assert.equal(state().extraBeastSlots,21);
  assert.deepEqual(names(),[]);
  a.items=[];
  assert.equal(state().extraBeastSlots,14);
  assert.equal(state().maxTrainableBeasts,21);
  assert.equal(b.items.length,2);
});

test("Interrogate uses P and skill ranks, no Survival alternative",()=>{
  const a=master();
  a.system.skills={interrogate:{total:50}};
  const [preset]=contestPresets(a.items[0]);
  assert.deepEqual(contestChoices(a,preset.left,preset.rule).map(c=>[c.key,c.char,c.threshold]),[["interrogate","per",100]]);
  assert.equal(contestChoices(a,preset.right,preset.rule,true)[0].threshold,20);
  assert.equal(protectedBySlaanesh(actor("ward",trait("Mark of Slaanesh"))),true);
});

test("Unusual Animals needs one species, resolvable minions, distinct actors",()=>{
  const a=master(),doc={name:"Unusual Animals",system:{requirement:"Подчинить 3 Бхаргези или 5 Кхимер"}};
  const pets=Array.from({length:7},(_,i)=>({...actor("x"+i),name:i<2?"Когтистый Дьявол":"Кхимера"}));
  globalThis.game={actors:new Map(pets.map(p=>[p.id,p]))};
  try {
    a.flags[ns].minions=pets.slice(0,6).map(link).concat(link(pets[5]));
    assert.equal(subjugationRequirement(a,doc).ok,false);
    a.flags[ns].minions.push(link(pets[6]));
    assert.equal(subjugationRequirement(a,doc).ok,true);
  }finally{delete globalThis.game;}
});

test("A mask uses P metres, combat Survival, own physical tests and one turn",async()=>{
  const a=master(),b=actor("pet"),token={actor:b,center:{x:3501,y:0}},source={actor:a,center:{x:0,y:0}};
  for (const q of ["poor","good","best","artisan"]) {
    a.items[1].system.quality=q;
    assert.deepEqual(qualityEffects(a.items[1]).auto,{});
  }
  const check=()=>collectItemSkillBonuses(a,{skillKey:"survival"}).flatBonus;
  assert.equal(check(),0);
  globalThis.game={combat:{id:"fight",round:3,turn:2,started:true,combatants:[{actor:a,token:{object:source}}]}};
  globalThis.canvas={scene:{grid:{size:100,distance:2,units:"м"}},tokens:{placeables:[source,token]}};
  try{
    assert.equal(check(),20);
    assert.match(maskEligibility(a,b,token).reason,/собственного/);
    a.flags[ns].minions=[link(b)];
    assert.match(maskEligibility(a,b,token).reason,/70 м/);
    const msg={isContentVisible:true,isOwner:true,speaker:{actor:b.id},rolls:[{formula:"1d100"}],flags:{[ns]:{
      testMeta:{threshold:50,charKey:"ag"},beastTest:{combat:"fight",round:3,turn:2}}}};
    assert.ok(rerollable(b,msg));
    msg.flags[ns].testMeta.charKey="wp";
    assert.ok(!rerollable(b,msg));
    msg.flags[ns].testMeta.charKey="s";
    game.combat.turn++;
    assert.ok(!rerollable(b,msg));
    assert.match(beastAttack(b,[source]).blocked,/Укротителя/);
    const morale=supernatural=>beastMorale(b,{moraleSources:[],moraleBonus:0},{kind:"morale",supernatural});
    assert.equal(morale(false).moraleAutoPass,true);
    assert.equal(morale(true).moraleBonus,30);
    a.setFlag=async(n,k,v)=>{a.flags[n][k]=v;};
    assert.ok(await beastMindControl(b));
    assert.ok(await beastMindControl(b));
    assert.equal(a.flags[ns].beastControlled.length,1);
    assert.match(beastAttack(b,[]).blocked,/бездействует/);
    game.combat.id="next";
    assert.equal(beastAttack(b,[]).blocked,undefined);
    game.combat.started=false;
    assert.equal(check(),0);
  }finally{delete globalThis.game;delete globalThis.canvas;}
});

test("Pack Hunters count others once per target, cap at +20 and reset on lost sight",async()=>{
  const tokens=Array.from({length:8},(_,i)=>({actor:actor("bird"+i,trait("Pack Hunters")),document:{
    uuid:"Token."+i,isOwner:true,flags:{[ns]:{}},async setFlag(n,k,v){this.flags[n][k]=v;}
  }}));
  globalThis.canvas={scene:{id:"a"},tokens:{placeables:tokens}};
  globalThis.foundry={utils:{randomID:()=>"series"}};
  try {
    const target=[tokens[7]];
    for(let i=0;i<6;i++) {
      const current=tokens[i].actor;
      assert.equal(beastAttack(current,target).bonus,Math.min(20,5*i));
      await recordPackAttack(current,target);
      await recordPackAttack(current,target);
      assert.equal(beastAttack(current,target).bonus,Math.min(20,5*i));
    }
    assert.equal(beastAttack(tokens[6].actor,[tokens[0]]).bonus,0);
    tokens[0].actor.system.conditions.blinded=true;
    await clearLostSight();
    tokens[0].actor.system.conditions.blinded=false;
    assert.equal(beastAttack(tokens[6].actor,target).bonus,0);
  }finally{delete globalThis.foundry;delete globalThis.canvas;}
});
