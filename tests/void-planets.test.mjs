import test from "node:test";
import assert from "node:assert/strict";
import { genPlanetTraits, genMoonTraits, genResources, refreshVoidTerrain } from "../module/constants/void-planets.mjs";

const stream = (...values) => () => values.shift() ?? 0.41;
const primary = "primaryBiosphere";
const outer = "outerReaches";
const inner = "innerCauldron";
function moon(zone, seq, star = "", features = null) {
  return genMoonTraits({zone,bodyType:"gasGiant"},1,star,stream(...seq),features);
}

test("С. 196–198. Коричневый карлик, орбиты, зоны лун и ограничение размера", () => {
  const b = genPlanetTraits(outer,true,1,"",() => 0.999);
  assert.equal(b.bodyLabel,"Коричневый карлик");
  assert.equal(b.gravityLabel,"Титаническая");
  assert.equal(b.moonCount,18);
  assert.equal(b.orbitalFeatures.split(", ").length,18);
  assert.equal(b.moonZone,primary);
  assert.equal(b.atmospherePresence,"heavy");
  assert.equal(b.landmarks.split(", ").length,3);
  const m = genMoonTraits(b,1,"",stream(0.9,0.5,0.5,0.8,0.5));
  assert.equal(m.climate,"temperate");
  assert.equal(m.bodySize,"vast");
  assert.equal(m.orbitalFeatures,undefined);
  const m2 = genMoonTraits({ zone:outer,bodySize:"small" },1,"",() => 0.999);
  assert.equal(m2.bodySize,"small");
  assert.ok(m2.dense);
});

test("С. 191, 198–200. Чёрная дыра, метан, CO₂, экстремальный климат и экзотическая жизнь", () => {
  const ordinary = [0.5,0.5,0.5,0.8,0.5,0.99];
  assert.equal(moon(primary,ordinary).habitability,"verdant");
  const frozen = moon(inner,ordinary,"blackHole");
  assert.deepEqual([frozen.climate,frozen.habitability], ["ice","trappedWater"]);
  const gas = moon(outer,[0.5,0.5,0.5,0.25,0.79,0.5,0.049]);
  assert.deepEqual([gas.atmosphereKind,gas.climate,gas.habitability,gas.exotic], ["Углекислая","cold","inhospitable",true]);
  const dry = moon(inner,[0,0.8,0.2,0.05]);
  assert.equal(dry.atmospherePresence,"none");
  assert.equal(dry.climate,"burning");
  assert.equal(dry.exotic,undefined);
  assert.equal(dry.appearance,"Мёртвый мир");
  const methane = moon(primary,[0.5,0.5,0.5,0.25,0.50]);
  assert.equal(methane.atmosphereKind,"Метановая");
  assert.ok(genResources("moon",methane,null,null,() => 0).promethium > 0);
});

test("С. 188, 201–203. Гавань, два броска черт и дополнительное органическое соединение", () => {
  const t = moon(primary,[0.4,0.4,0.4,0.5,0.5,0.5,0,0,0,0.99,0.67,0.02], "", new Set(["haven","havenAdded"]));
  assert.deepEqual([t.atmosphereType,t.habitability], ["pure","verdant"]);
  assert.equal(t.territories.length,3);
  assert.deepEqual(t.territories[0], {landscape:"Лес",traits:["Уникальное соединение","Экзотическая природа"]});
  assert.equal(t.appearance,"Мир смерти");
  assert.equal(genResources("moon", t, null, null, () => 0).organics,1);
});

test("С. 204–206. Скрытые залежи не видны в ресурсах. Верхняя граница малой массы не затрагивает археотех", () => {
  const tiny = {bodySize:"lowDensity"};
  const r = genResources("planet",tiny,null,null,stream(0.55,0.68,0,0.999,0,0.9,0.99,0.99,0.99,0.99));
  assert.deepEqual([r.ore,r.archeotech], [40,91]);
  assert.deepEqual(tiny.hiddenDeposits, [{key:"phlogiston",abundance:40,detail:""}]);
  assert.equal(r.phlogiston,0);
  const vast = {bodySize:"vast"};
  const v = genResources("moon",vast,null,null,() => 0.999);
  assert.equal(v.phlogiston,100);
  assert.ok(v.xenosRuins);
  assert.equal(v.organics,0);
  assert.equal(vast.hiddenDeposits.length,3);
  assert.equal(vast.hiddenDeposits[0].abundance,110);
  assert.equal(genResources("moon",vast,{populated:true,key:"xenos"},null,() => 0).phlogiston,100);
});

test("С. 204. Заброшенные станции, кладбища и газовые гиганты", () => {
  const g = {}, s = {}, a = {};
  assert.equal(genResources("shipGraveyard",g,null,null,() => 0).archeotech,27);
  assert.equal(g.deposits.length,3);
  assert.equal(genResources("derelict",s,null,null,() => 0.999).xenosRuins,50);
  assert.equal(s.deposits.length,4);
  assert.equal(s.deposits[0].detail,"Крууты");
  assert.equal(genResources("gasGiant",a,null,null,() => 0).promethium,1);
  assert.equal(a.deposits.length,1);
  assert.deepEqual(a.hiddenDeposits,[]);
});

test("Повторяемость всех физических и ресурсных бросков от единого потока", () => {
  function run(seed) {
    const rng = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
    return Array.from({length:60},(_,i) => {
      const giant = i%2 === 1;
      const t = genPlanetTraits([inner,primary,outer][i%3],giant,1,"",rng);
      return [t,genResources(giant ? "gasGiant" : "planet",t,null,new Set(["bountiful"]),rng)];
    });
  }
  assert.deepEqual(run(904),run(904));
  assert.notDeepEqual(run(123),run(904));
});

test("Перевыбор жизни обновляет поверхность и оставляет прежние орбиты и запасы", () => {
  const t = { bodyType:"planet", bodySize:"large", atmospherePresence:"none", climate:"ice",
    habitability:"inhospitable", exotic:true, moonCount:2, deposits:[{key:"ore",abundance:27}] };
  assert.equal(refreshVoidTerrain(t, () => 0), t);
  assert.equal(t.appearance,"Безвоздушный мир");
  assert.equal(t.territories.length,1);
  t.exotic = false;
  refreshVoidTerrain(t, () => 0);
  assert.equal(t.appearance,"Мёртвый мир");
  assert.deepEqual(t.territories,[]);
  Object.assign(t,{ atmospherePresence:"moderate", climate:"temperate", habitability:"verdant" });
  refreshVoidTerrain(t, () => 0.41);
  assert.equal(t.continents,3);
  assert.equal(t.territories.length,5);
  assert.ok(t.landmarks);
  assert.equal(t.moonCount,2);
  assert.equal(t.deposits[0].abundance,27);
});
