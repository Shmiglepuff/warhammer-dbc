import test from "node:test";
import assert from "node:assert/strict";
import {
  DAEMON_DISTORTION, SHIP_DEFILEMENT_THRESHOLDS, SHIP_DISTORTIONS,
  applyDefilementCost, distortionJournalText, distortionPatron, findDistortion, findSubmutation,
  resolveShipDistortions, submutationPatron
} from "../module/constants/ship-corruption.mjs";

const threshold = SHIP_DEFILEMENT_THRESHOLDS[2];
const rolls = (...values) => async formula => {
  assert.ok(values.length, "Лишний бросок " + formula);
  return values.shift();
};

test("С. 159–165 · все исходы d100 и семи таблиц d10 без пропусков и пересечений", () => {
  assert.deepEqual(SHIP_DEFILEMENT_THRESHOLDS.map(t=>[t.dp,t.mod]), [[10,40],[30,20],[50,0],[70,-20],[90,-40]]);
  for(let n=1;n<=100;n++) {
    assert.equal(SHIP_DISTORTIONS.filter(r=>r.min<=n && r.max>=n).length,1);
    assert.ok(findDistortion(n).desc);
  }
  const subtables = SHIP_DISTORTIONS.filter(t=>t.submut);
  assert.equal(subtables.length,7);
  for(const dist of subtables) {
    for(let n=1;n<=10;n++) {
      assert.equal(dist.submut.table.filter(r=>r.min<=n && r.max>=n).length,1);
      assert.ok(findSubmutation(dist.submut,n).desc);
    }
    const patrons = dist.submut.table.map(s=>submutationPatron(dist,s)).filter(Boolean);
    assert.equal(new Set(patrons).size,dist.min===30 ? 0 : 4);
  }
});

test("Касание богов · повторный результат и вложенный выбор бога без лишнего d10", async () => {
  const entries = await resolveShipDistortions({threshold,roll:rolls(15,6,16,24)});
  assert.equal(entries.length,3);
  assert.equal(distortionPatron(entries),"Кхорн");
  assert.deepEqual(entries.map(e=>e.submut),["Закалённая медь","Закалённая медь","Кровопускатели"]);
  assert.deepEqual(entries.map(e=>e.subRoll),[6,null,null]);
  const [picked] = await resolveShipDistortions({threshold,roll:rolls(13),chooseSubmutation: async ()=>5});
  assert.equal(picked.submut,"Панихида");
  assert.deepEqual(await resolveShipDistortions({threshold,roll:rolls(13),chooseSubmutation: async ()=>null}),[]);
  const nested = await resolveShipDistortions({threshold,roll:rolls(15,1,30,10)});
  assert.equal(nested[1].submut,"Килевой");
});

test("Колдовская мощь · таблица оружия сохраняется в журнале", async () => {
  const [entry] = await resolveShipDistortions({threshold:SHIP_DEFILEMENT_THRESHOLDS[0],roll:rolls(31)});
  assert.equal(entry.name, "Колдовская мощь");
  assert.equal(entry.voidPage, 163);
  assert.deepEqual(entry.table.values.slice(2),[0,0,"⌈эPR / 2⌉",1,6,15]);
  assert.match(distortionJournalText(entry),/Penetrating \(Armour, Void Shields\)/);
});

test("Осквернённый дух · шесть отдельных пулов, 100 DP и уже имеющийся дух", async () => {
  const [ordinary] = await resolveShipDistortions({threshold,roll:rolls(11,5,6,7,8,9,10)});
  assert.deepEqual(ordinary.table.values,[0,30,0,0,0,31,32,33,34,35]);
  const pool = [];
  const [daemon] = await resolveShipDistortions({threshold:DAEMON_DISTORTION,roll:async f=>{pool.push(f);return 20;}});
  assert.deepEqual(pool,Array(6).fill("10d10"));
  assert.deepEqual(daemon.table.values,[0,65,0,0,0,65,65,65,65,65]);
  const [extra] = await resolveShipDistortions({threshold:DAEMON_DISTORTION,history:[ordinary],roll:rolls(100)});
  assert.equal(extra.name,"Варп-охотник");
  assert.equal(extra.daemon,true);
});

test("Каждый новый DP снижает CM только у нехаоситов", () => {
  const state = {defilement:9,crew:{morale:70}};
  const update = {system:{defilement:14,crew:{morale:68}}};
  applyDefilementCost(state,update);
  assert.equal(update.system.crew.morale,63);
  const chaos = {"system.defilement":14,"system.crewIsChaos":true};
  applyDefilementCost(state,chaos);
  assert.ok(!("system.crew.morale" in chaos));
});
