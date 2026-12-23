import test from "node:test";
import assert from "node:assert/strict";
import { genNatives, populateNatives, genPopulationSize, genColonyCount, genDefense, depleteColony }
  from "../module/constants/void-settlements.mjs";
const rolls = (...values) => () => values.shift() ?? 0;
const world = (habitability = "verdant") => ({ bodyType:"planet", habitability,
  territories:[{landscape:"Лес",traits:[]}], resources:{ore:40,organics:10},
  deposits:[{key:"ore",abundance:40},{key:"organics",abundance:10}],hiddenDeposits:[{key:"ore",abundance:100}] });

test("С. 208. Порог появления и возможный уровень развития зависят от среды", () => {
  const lush = world(), barren = world("inhospitable");
  assert.equal(genNatives(lush,rolls(0.69)),false);
  assert.equal(genNatives(barren,rolls(0.89)),false);
  assert.equal(genNatives(lush,rolls(0.70,0.18,0.20)),true);
  assert.equal(lush.development,"basic");
  assert.equal(lush.resources.ore,33);
  assert.equal(lush.resources.organics,10);
  assert.equal(lush.hiddenDeposits[0].abundance,100);
  assert.equal(genNatives(barren,rolls(0.90,0.18,0.20)),true);
  assert.equal(barren.development,"advanced");
  assert.match(barren.population.notes,/Переселенцы/);
  assert.equal(genNatives({bodyType:"gasGiant"}, () => 0.99),false);
});
test("С. 209–210. Пустоплаватели эльдар и орков истощают мир по разным правилам", () => {
  const a = world(), o = world();
  genNatives(a, rolls(0.9,0,0.99));
  assert.equal(a.xenosSpecies,"aeldari");
  assert.equal(a.resources.ore,40);
  genNatives(o, rolls(0.9,0.51,0.99,0,0,0,0,0.4));
  assert.equal(o.xenosSpecies,"ork");
  assert.equal(o.resources.ore,31);
  assert.equal(o.territories[0].landscape,"Пустошь");
  assert.deepEqual(o.territories[0].traits,["Разрушенная"]);
});
test("С. 210. Мир рак’гол возможен только в одиночестве, дубль даёт планетарную рад-зону", () => {
  const a = world(), b = world(), c = world();
  assert.equal(populateNatives([{system:a}],false,rolls(0.8,0.79,0.9)),1);
  assert.equal(a.xenosSpecies,"rakgol");
  assert.equal(a.planetaryRadiation,true);
  assert.ok(a.territories[1].traits.includes("Вирулентная"));
  assert.equal(populateNatives([b,c],false,() => 0.79),2);
  assert.notEqual(b.xenosSpecies,"rakgol");
  assert.notEqual(c.xenosSpecies,"rakgol");
});
test("С. 212. Число колоний, три столбца численности и начальное истощение", () => {
  assert.equal(genColonyCount("humans",rolls(0.59)),1);
  assert.equal(genColonyCount("heretics",rolls(0.6)),2);
  assert.equal(genColonyCount("mechanicus",rolls(0.4,0.349)),3);
  assert.equal(genColonyCount("imperium",rolls(0.39,0.35)),1);
  assert.equal(genPopulationSize("humans",true,rolls(0.25)),"Вождество");
  assert.equal(genPopulationSize("pirates",false,rolls(0.9)),"Налётчики");
  const w = world();
  w.population = {size:genPopulationSize("imperium",true,rolls(0.05))};
  assert.equal(w.population.size,"Колония");
  depleteColony(w,rolls(0.9,0.9));
  assert.deepEqual([w.resources.ore,w.resources.organics],[35,5]);
});
test("С. 213–214. Доли обороны, патрули, профиль станции и ограничение сферы круутов", () => {
  assert.equal(genDefense("imperium",2,"",rolls(0.269)).strength,"Незначительная");
  const full = genDefense("imperium",2,"",() => 0.99);
  assert.deepEqual([full.guns,full.soldiers,full.ships,full.cruisers],[18,6000,12,5]);
  assert.match(full.patrols,/Лунный ×5/);
  const out = genDefense("xenos",1,"kroot",() => 0.99);
  assert.deepEqual([out.guns,out.soldiers,out.ships,out.cruisers],[9,3000,6,1]);
  const station = genDefense("xenos",0,"ork",() => 0.99);
  assert.deepEqual([station.guns,station.soldiers,station.ships],[null,3000,6]);
  assert.equal(genDefense("pirates",1,"",() => 0.99).ships,0);
  assert.equal(genDefense("imperium",1,"",rolls(0.6,0.1,0.5,0.29)).ships,0);
});
