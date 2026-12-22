import test from "node:test";
import assert from "node:assert/strict";
import { ignoresTelepathy, inevitableDefense } from "../module/elite/xenos-passives.mjs";
import { powerWeapons } from "../module/elite/xenos-powers.mjs";
import { contestPresets, contestedResult } from "../module/elite/contest-rules.mjs";
import { evasionOutcome } from "../module/combat/defense.mjs";
import { applyPsyEffectToActor } from "../module/combat/psy/apply.mjs";
import { applyDamageToToken } from "../module/combat/damage/relay.mjs";

const actor = (...names) => ({items:names.map(name=>({name,type:"talent"}))});
const power = discipline => ({flags:{"warhammer-dbc":{psyCast:{discipline}}}});
const medusa = actor("Чуждое Сознание, Чуждые Силы", "Неизбежный");
const dancer = actor("Inevitable");

test("Медуза · входящие урон и эффекты Телепатии исключаются у одной цели", async () => {
  const message = power("telepathy");
  assert.ok(ignoresTelepathy(medusa, message));
  assert.equal(ignoresTelepathy(medusa, power("pyromancy")), false);
  assert.equal(ignoresTelepathy(medusa, {}), false);
  assert.equal(ignoresTelepathy(dancer, message), false);
  assert.deepEqual(inevitableDefense(medusa, message, "blast"), {});
  const game = globalThis.game;
  try {
    globalThis.game = { messages:new Map([["cast",message]]) };
    for (const kind of ["charDamage","debuff","condition","fear","heal"]) {
      const result = await applyPsyEffectToActor(medusa,{kind,silent:true},{messageId:"cast"});
      assert.deepEqual(result,{ok:true,kind,immune:true});
    }
    assert.ok(await applyDamageToToken({actor:medusa},[{damage:7},{damage:4}],{attackMessageId:"cast"}));
  } finally { globalThis.game = game; }
});

test("Неизбежный · одиночный выстрел с сохранением цены Cheap Shot", () => {
  const single={success:true,deg:1};
  assert.ok(inevitableDefense(dancer,power("pyromancy"),"").psy);
  for(const key of ["blast","flush","storm"]) {
    const {grouped}=inevitableDefense(dancer,{},"powerField,"+key);
    assert.ok(grouped);
    assert.equal(evasionOutcome(single,5,1,"Dodge",grouped).evaded,5);
    assert.equal(evasionOutcome(single,5,2,"Dodge",grouped).evaded,0);
    assert.equal(evasionOutcome({success:false,deg:3},5,1,"Dodge",grouped).evaded,0);
    assert.equal(evasionOutcome(single,5,1,"Dodge",inevitableDefense(actor(),{},key).grouped).evaded,1);
  }
  assert.deepEqual(inevitableDefense(dancer,{},"spray"),{});
});

test("Почтенный Мастер · сохранил результат как инициатор и как оппонент", () => {
  const [preset] = contestPresets({name:"Are–Oras Elourge / Почтенный Мастер"});
  assert.equal(preset.left,"ws s");
  assert.equal(preset.right,"ws s");
  const loser={score:-2,threshold:60,supernatural:true};
  const expert={score:3,threshold:40,honoured:true};
  assert.deepEqual(contestedResult(expert,loser),{winner:"right",degrees:1,forced:true});
  for (const char of ["ws","s"]) {
    const winner={...expert,char};
    assert.deepEqual(contestedResult(winner,loser),{winner:"left",degrees:5,master:true});
    assert.deepEqual(contestedResult(loser,winner),{winner:"right",degrees:5,master:true});
    assert.deepEqual(contestedResult({...winner,supernatural:true},loser),{winner:"left",degrees:5});
    assert.deepEqual(contestedResult(winner,{...loser,score:3}),{winner:"right",degrees:1});
  }
});

test("Медуза · таблица Deadly Natural Weapons, стр. 108",async()=>{
  const owner={items:[{type:"trait",name:"Deadly Natural Weapon (2, Щупальца; 7, Укус)"}]};
  const profiles=await powerWeapons(owner,"fangs");
  assert.deepEqual(profiles.map(({system:s})=>[s.damage,s.penetration,s.range,s.balance,s.weaponProps.map(p=>p.key)]),[
    ["1d10+2",2,5,-2,["reinforced","flexible"]],["1d10+7",7,0,-2,["reinforced","tearing"]]
  ]);
  assert.deepEqual(await powerWeapons(actor(),"fangs"),[]);
});

test("Медуза · обход From Beyond не отменяет отдельное бесстрашие", async () => {
  const {resolveFearTest}=await import("../module/automation/combat/chat-actions/fear.mjs");
  const target={system:{characteristics:{wp:{total:60}}},items:[{name:"From Beyond",type:"trait"}]};
  const opts={silent:true,isImportant:false,rollFn:()=>({total:10})};
  assert.ok((await resolveFearTest(target,opts)).autoPass);
  assert.equal((await resolveFearTest(target,{...opts,ignoreFromBeyond:true})).autoPass,false);
  target.items.push({name:"Fearless",type:"talent"});
  assert.ok((await resolveFearTest(target,{...opts,ignoreFromBeyond:true})).autoPass);
});
