import test from "node:test";
import assert from "node:assert/strict";
import { SHIP_COMPONENTS as C, parseShipProps } from "../module/constants/ship-components.mjs";
import { SHIP_PROPERTIES_LIST } from "../module/constants/ship-properties.mjs";
import { effectiveWeapon, shipQualityMods } from "../module/constants/ship-quality.mjs";
import { spFromInfluence, startingShipPoints } from "../module/constants/ship.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { componentPower, shipHeadway } from "../module/data/derived/void-profile.mjs";

function node(name, fields = {}) {
  const x = C.find(i => i.system.voidName.startsWith(name + "/"));
  assert.ok(x, name);
  return { type: "component", id: x.system.voidId, name: x.name, system: { ...structuredClone(x.system), ...fields } };
}
function prepare(items, voidStores = {}) {
  const actor = { items, system: { voidStores, origin: "Империум", crew: { population: 100, morale: 100 }, hullIntegrity: { value: 70 } } };
  prepareShipData(actor);
  return actor.system.derived;
}
test("Пустота I–IV. Все варианты 44 таблиц имеют независимый идентификатор и страницу", () => {
  assert.equal(C.length, 705);
  assert.equal(new Set(C.map(i => i.system.voidId)).size, C.length);
  assert.equal(new Set(C.map(i => i.system.voidSection)).size, 44);
  assert.equal(SHIP_PROPERTIES_LIST.filter(p => p.page).length, 94);
  const hulls = C.filter(i => i.system.kind === "hull");
  assert.equal(hulls.length, 180);
  for (const { name, system: s } of hulls) {
    const thrust = s.shipProps.filter(p => p.key === "thrust").reduce((n,p) => n + p.rating, 0);
    assert.ok(s.hull.people > 0, name);
    assert.equal(s.hull.headway, Math.ceil(s.chars.speed / 2) + 3 + thrust, name);
  }
  for (const c of C) assert.ok(c.system.voidPage >= 13 && c.system.voidPage <= 109, c.name);
});
test("С. 5. Среднее влияние, обмен оборудования и цена CR", () => {
  assert.deepEqual([0,10,11,20,21,31,41,51].map(spFromInfluence), [35,35,45,45,55,65,75,85]);
  assert.equal(startingShipPoints([10,11], 2, 20), 54);
  assert.equal(startingShipPoints(34, 0, 60), 55);
});
test("С. 7–12. Знак и дробь Power Hungry, адресат, топливо и встроенный модуль", () => {
  const { shipProps } = parseShipProps("Power Hungry (−¼; лэнсы), Fast (−2), Fuel Reserve (1 000), In-build (Главный грузовой трюм, 1/2)");
  assert.equal(componentPower({ kind: "weapon", weapon: { wType: "lance" } }, 9, shipProps), 6);
  assert.equal(componentPower({ kind: "weapon", weapon: { wType: "macrobattery" } }, 9, shipProps), 9);
  assert.equal(shipProps[1].rating, -2);
  assert.equal(shipProps[2].rating, 1000);
  assert.equal(shipProps[3].power, 2);
});
test("С. 56, 68, 70. Качество узлов меняет значения и свойства, сохраняя исходные данные", () => {
  const drive = node("Jovian Pattern Class 1 Drive", {quality: "best", qualityPicks: ["gen+4", "spc-2", "fast:+1"]}).system;
  assert.equal(drive.power, -39);
  const q = shipQualityMods(drive);
  assert.deepEqual([q.power, q.space, q.props.length], [-4,-2,0]);
  const augurs = C.filter(c => c.system.voidName.startsWith("M-100 Augur Array/"));
  assert.deepEqual(augurs.map(i => i.system.modValue), [0,10]);
  const w = node("Jovian Missile Battery", {quality: "best", qualityPicks: ["remove-slowReload","s+1"]}).system;
  assert.equal(effectiveWeapon(w).strength, 6);
  assert.deepEqual(effectiveWeapon(w).shipProps, []);
  assert.equal(w.shipProps[0].key, "slowReload");
});
test("С. 121–125, 143. Защита по дугам, распределение энергии, плазма и восстановление", () => {
  const items = [node("Lunar Class Cruiser"),node("Frontal Shield"),node("Single Void Shield Array"),node("Jovian Pattern Class 1 Drive")];
  const d = prepare(items);
  assert.deepEqual(d.armourByArc, { prow:26,stern:17,port:20,star:20,dorsal:20,keel:19 });
  assert.deepEqual([d.headway,d.people,d.builtInPower,d.power.generated], [6,95000,2,39]);
  const depleted = prepare(items, {plasma:0});
  assert.deepEqual([depleted.onFumes,depleted.headway,depleted.chars.speed,depleted.power.generated,depleted.chars.voidShields], [true,1,1,0,0]);
  const restored = prepare(items, {plasma:500,power:"shields",halfShields:true,shieldSpent:1});
  assert.deepEqual([restored.onFumes,restored.chars.speed,restored.voidShieldsBase,restored.chars.voidShields], [false,4,2,0]);
  assert.equal(shipHeadway({hull:{headway:0},speed:0,baseSpeed:0,thrust:5}).headway,0);
});

import { builtInNodes, hullWithBuiltIns } from "../module/helpers/void-builtins.mjs";
import { rollShipQuirks, SHIP_HISTORIES, SHIP_MACHINE_SPIRITS } from "../module/constants/void-quirks.mjs";
import { VOID_VEHICLE_ITEM_DEFAULTS as defaults } from "../module/data/defaults/items-void-vehicle.mjs";

test("С. 6. Каждый исход d100 и d10 попадает ровно в один диапазон", () => {
  for (const [table, size] of [[SHIP_HISTORIES,100],[SHIP_MACHINE_SPIRITS,10]]) {
    for (let i=1;i<=size;i++) assert.equal(table.filter(t => t.roll <= i && i <= t.max).length,1);
  }
  assert.equal(rollShipQuirks(() => 0.99)[0].freeNode,"supplemental-trophy-room");
  assert.equal(rollShipQuirks(() => 0.84)[0].props,"Rugged Hull (-5)");
});

test("С. 10. У всех 89 корпусов полностью определены встроенные узлы. Энергетический бюджет учитывается один раз", async () => {
  let total = 0, ships = 0;
  for (const hull of C.filter(x => x.system.kind === "hull")) {
    const expected = hull.system.shipProps.filter(p => p.key === "inbuild").reduce((n,p) => n+p.count,0);
    const found = builtInNodes(hull,C);
    assert.equal(found.length, expected, hull.name);
    if (expected) ships++;
    total += found.length;
  }
  assert.deepEqual([ships,total],[89,163]);
  const parts = await hullWithBuiltIns(node("Lunar Class Cruiser"));
  const [hull,gun] = parts;
  assert.equal(gun.system.weapon.arc,"prow");
  assert.equal(gun.system.voidBuiltIn,hull.system.voidId);
  let ship = prepare(parts);
  assert.deepEqual([ship.power.used,ship.space.used,ship.sp.spent], [2,0,hull.system.sp]);
  gun.system.damaged = true;
  ship = prepare(parts);
  assert.equal(ship.power.used,0);
  assert.equal(ship.wc.over,false);
  const stores = await hullWithBuiltIns(node("Universe Class Mass Conveyor"));
  assert.equal(prepare(stores).power.generated,10);
});

test("Кузница подбирает узлы по шаблону и сохраняет встроенный «Марс» при смене орудий", async () => {
  const {sfDefaults,sfRollPlan} = await import("../module/apps/ship-forge.mjs");
  const pack = {
    folders:[...new Set(C.map(c=>c.folder))].map(f => ({name:f.at(-1),id:f})),
    getIndex:async () => C.map(c=>({...c, _id:c.system.voidId}))
  };
  const oldGame=globalThis.game, oldFoundry=globalThis.foundry;
  try {
    globalThis.game={packs:new Map([["warhammer-dbc.ship-components",pack]])};
    globalThis.foundry={utils:{randomID:()=>"17"}};
    const options = {...sfDefaults(), seed:"alpha",hull:"hull-lunar-class-cruiser"};
    const p = await sfRollPlan(options);
    const rerolled = await sfRollPlan({...options,plan:p},"weapons");
    for (const plan of [p,rerolled]) {
      assert.equal(plan.comps.filter(c => c.kind === "history").length,2);
      const prow = plan.comps.filter(c => c.arc === "prow");
      assert.equal(prow.length,1);
      assert.equal(prow[0].voidBuiltIn,options.hull);
      assert.equal(prow[0].sp,0);
      assert.ok(plan.comps.every(c => !c.inertialess));
    }
  } finally { globalThis.game=oldGame; globalThis.foundry=oldFoundry; }
});

test("Каталог не теряет поля в схеме Foundry. Нулевые профили отличаются от незаполненных", () => {
  const missing = new Set();
  for (const c of C) {
    for (const key of Object.keys(c.system)) if (!(key in defaults.component)) missing.add(key);
    for (const part of ["hull","weapon","chars"]) for (const key of Object.keys(c.system[part])) {
      if (!(key in defaults.component[part])) missing.add(part+"."+key);
    }
  }
  assert.deepEqual([...missing],[]);
  assert.equal(defaults.component.hull.headway,null);
  assert.equal(defaults.component.hull.profilePowerUsed,null);
  assert.equal(prepare([node("Thor Ordinancer Frigate")]).combat.torpedoAimer,20);
  assert.equal(prepare([node("Thor Ordinancer Frigate")]).aimer,0);
});
