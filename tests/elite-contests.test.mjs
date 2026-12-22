import test from "node:test";
import assert from "node:assert/strict";
import { contestedResult, contestChoices, contestPresets } from "../module/elite/contest-rules.mjs";

const actor = {
  system: {
    characteristics: Object.fromEntries(["s","ws","ag","wp","int","per","fel","t","bs"].map((k,i)=>[k,{total:40+i}])),
    skills: { deceive: { total:56 }, techUse:{total:64} }, psyker: { currentRating: 4 },
    groupSkills: { trade: [{name:"Танцор", char:"ag", total:72}] }
  }, items:[{name:"False Blade / Ложный Клинок"}, {name:"Dogmatix / Догматикс"}]
};
const check = (a,b,ta,tb,rule) => contestedResult({score:a,threshold:ta},{score:b,threshold:tb},rule);

test("Встречная проверка · обычная, безопасная, психотест и равные результаты", () => {
  assert.deepEqual(check(3,-2),{winner:"left",degrees:5});
  assert.deepEqual(check(-2,-4),{winner:"left",degrees:2});
  assert.deepEqual(check(-2,3,40,50,"safe"),{winner:"right",degrees:3});
  assert.deepEqual(check(-2,-5,40,50,"psy"),{winner:"failed",degrees:0});
  assert.deepEqual(check(3,3,40,50),{winner:"right",degrees:1});
  assert.deepEqual(check(3,3,50,50),{winner:"tie",degrees:0});
  for(let i=-12;i<=12;i++) for(let j=-12;j<=12;j++) {
    if (!i || !j) continue;
    const a=check(i,j,40,60), b=check(j,i,60,40);
    assert.equal(a.degrees, Math.abs(i-j)||1);
    assert.equal(a.degrees, b.degrees);
    assert.notEqual(a.winner, b.winner);
  }
});
test("Встречные проверки · замена характеристики, ранг навыка, альтернативы, тPR", () => {
  const values = (code,rule) => contestChoices(actor,code,rule).map(v=>v.threshold);
  assert.deepEqual(values("ws+10"), [51,61]);
  assert.deepEqual(values("deceive.int+40 deceive+40"), [94,96]);
  assert.deepEqual(values("dancer-40"), [32]);
  assert.deepEqual(values("wp-40","pr"), [23]);
  assert.deepEqual(values("chymist+10"), [34]);
  assert.equal(contestChoices(actor,"techUse-10")[0].twice,true);
  assert.equal(contestPresets({name:"A Proxy War / Война Чужими Руками"}).length,2);
  assert.equal(contestPresets({name:"Танец"}).length,0);
  assert.equal(contestPresets({name:"Гипно–Программирование"})[0].rule,"safe");
});

import { eliteFormulas } from "../module/elite/formulas.mjs";
import { reversedTest } from "../module/elite/reversal.mjs";
import { compareBladeRolls, bladeAllowance, bladePool, awardBlades } from "../module/elite/blades.mjs";
import { evalTest } from "../module/helpers/test.mjs";

test("Обращение броска · 00, 01, дубль переговоров и обычный провал", () => {
  const run = (rv, social = false) => reversedTest(rv, n => evalTest(n, 43), social);
  assert.equal(run(100).rv,100);
  assert.equal(run(1).rv,10);
  assert.equal(run(47).rv,74);
  assert.equal(run(22,true).deg,6);
  assert.equal(run(66,true).deg,1);
  assert.equal(run(66,true).success,true);
  assert.equal(run(66).success,false);
});

test("Клинки Судьбы · отдельный запас и один прирост за ход", async () => {
  const a = { flags: {}, system:{ characteristics: {int:{bonus:3}} },
    items:new Map([["a",{name:"Клинки Судьбы",type:"trait"}],["b",{name:"Чтец Течения",type:"talent"}]]),
    async update(changes) { this.flags["warhammer-dbc"]={fateBlades:changes["flags.warhammer-dbc.fateBlades"]}; } };
  const combat = { id:"x",started:true,round:1,combatant:{actor:a} };
  await awardBlades(combat);
  await awardBlades(combat);
  assert.equal(bladePool(a,combat),2);
  combat.round++;
  await awardBlades(combat);
  assert.equal(bladePool(a,combat),3);
  assert.equal(bladePool(a,{...combat,id:"new"}),0);
  assert.equal(bladeAllowance(a,{}),0);
  assert.equal(compareBladeRolls(a,40,52,79),true);
  assert.equal(compareBladeRolls(a,40,52,22),false);
  a.items.delete("a");
  assert.equal(bladePool(a,combat),0);
});

test("Формулы элиток · только целые бонусы и законченные выражения", () => {
  const sys={characteristics:{wp:{bonus:7}},psyker:{rating:8,currentRating:5},corruption:{value:46}};
  const r=eliteFormulas("2d10+W.b, 1d5+бPR, 3×тPR, Cor.b×2, 1d10+W.b×2, 25d5+бPR, 1d10+I.b",sys);
  assert.deepEqual(r.actions.map(a=>a.key),["2d10+7","1d5+8"]);
  assert.ok(r.values.some(v=>v.value==="3×тPR = 15"));
  assert.ok(r.values.some(v=>v.value==="Cor.b×2 = 8"));
  assert.deepEqual(eliteFormulas("1d10+бPR+3",sys).actions,[]);
});
