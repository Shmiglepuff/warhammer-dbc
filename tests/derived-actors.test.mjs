import test from "node:test";
import assert from "node:assert/strict";
import { calcMovement } from "../module/data/derived/movement.mjs";
import {
  prepareCharacterData,
  registerDerivedActorProvider,
  DERIVED_ACTOR_PROVIDERS
} from "../module/data/derived/character.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { prepareHordeData } from "../module/data/derived/horde.mjs";
import { prepareVehicleData } from "../module/data/derived/vehicle.mjs";
import { prepareStarSystemData } from "../module/data/derived/star-system.mjs";
import { ownedTalents } from "../module/constants/talent-mechanics.mjs";

function makeCharacteristics(overrides = {}) {
  const keys = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
  const out = {};
  for (const k of keys) {
    out[k] = { base: 30, advance: 0, improvement: 0, supernatural: 0, cost: 0, ...(overrides[k] || {}) };
  }
  return out;
}

test("calcMovement считает SPD и дистанции с минимумом 0.5", () => {
  assert.deepEqual(calcMovement(4, 0), { spd: 4, halfMove: 4, move: 8, charge: 12, run: 24 });
  assert.deepEqual(calcMovement(1, -2), { spd: 0.5, halfMove: 0.5, move: 1, charge: 1.5, run: 3 });
});

test("prepareCharacterData использует system.slug после переименования предметов и вызывает DERIVED_ACTOR_PROVIDERS", () => {
  const actor = {
    type: "character",
    _source: { system: { fate: { max: 3 } } },
    system: {
      race: "human",
      alignment: "loyalist",
      size: 0,
      characteristics: makeCharacteristics({ t: { base: 40 }, wp: { base: 40 }, int: { base: 45 }, ag: { base: 35 } }),
      fatigue: { value: 0, max: 0 },
      cognition: { value: 0, max: 0, regen: 0 },
      energy: { value: 2, max: 4 },
      fate: { value: 3, max: 3 },
      corruption: { value: 0, limit: 100 },
      insanity: { value: 0 },
      skills: {},
      groupSkills: {}
    },
    items: [
      { id: "t1", type: "trait", name: "Мой Переименованный Панцирь", system: { slug: "natural-armour", effects: { armourAll: 6 } } },
      { id: "m1", type: "talent", name: "Сила Духа (переим.)", system: { slug: "mental-fortitude" } },
      { id: "v1", type: "talent", name: "Секретный Кэш Памяти", system: { slug: "virtual-memory" } },
      { id: "p1", type: "talent", name: "Скрытый Резерв", system: { slug: "power-cache" } },
      { id: "ms1", type: "talent", name: "Сверхточный Выстрел", system: { slug: "mighty-shot" } }
    ]
  };

  const dispose = registerDerivedActorProvider("test-hook", (_act, sys) => {
    sys.testHookApplied = true;
  });

  try {
    prepareCharacterData(actor);

    assert.equal(actor.system.absorption.toughnessBonus, 4);
    assert.equal(actor.system.absorption.armorOnly.body, 6);
    assert.equal(actor.system.absorption.body, 10);
    assert.equal(actor.system.fatigue.max, 12); // T.b(4) + 2*W.b(4)
    assert.equal(actor.system.cognition.max, 6); // I.b(4) + 2
    assert.equal(actor.system.energy.bonusMax, 2); // ceil(4 / 2)
    assert.equal(actor.system.energy.maxTotal, 6);
    assert.equal(actor.system.testHookApplied, true);

    const talents = ownedTalents(actor);
    assert.equal(talents.has("Mighty Shot"), true);
    assert.ok(talents.get("Mighty Shot").mech);
  } finally {
    dispose();
  }

  assert.equal(DERIVED_ACTOR_PROVIDERS.some(p => p.id === "test-hook"), false);
});

test("prepareShipData считает энергию, пространство, корпус и трюм", () => {
  const ship = {
    type: "ship",
    system: {
      spMax: 45,
      hullIntegrity: { value: 30 },
      crew: { population: 80, morale: 75 },
      defilement: 0,
      passengersAboard: 1
    },
    items: [
      {
        type: "component",
        name: "Рейдер",
        system: {
          kind: "hull", sp: 20, quality: "common",
          hull: { powerGen: 35, spaceMax: 30, hullIntegrity: 35, weaponCapacity: "P1/D1", turnArc: "90°" },
          chars: { speed: 8, manoeuvrability: 15, detection: 10, voidShields: 1, armour: 18, turretRating: 1 }
        }
      },
      { type: "component", name: "Турбина", system: { kind: "drive", sp: 5, power: 10, space: 8, status: "intact", quality: "common" } },
      { type: "component", name: "Сломанный сенсор", system: { kind: "augur", sp: 2, power: 5, space: 3, damaged: true, quality: "common" } },
      { type: "cargo", name: "Прометей", system: { lc: 4, quantity: 3, price: 2 } }
    ]
  };
  prepareShipData(ship);
  assert.equal(ship.system.derived.power.generated, 35);
  assert.equal(ship.system.derived.power.used, 10);
  assert.equal(ship.system.derived.space.free, 19); // 30 - 8 - 3
  assert.equal(ship.system.derived.lc.used, 12);
  assert.equal(ship.system.derived.overBudget, false);
});

test("prepareHordeData считает боевой размер, урон и состояние орды", () => {
  const horde = {
    type: "horde",
    system: {
      sizeMod: 0,
      magnitude: { value: 40, start: 100 },
      enemiesInMelee: 2,
      characteristics: makeCharacteristics({ ag: { base: 30 } })
    }
  };
  prepareHordeData(horde);
  assert.equal(horde.system.derived.magSize, 3);
  assert.equal(horde.system.derived.magDamageDice, 2);
  assert.equal(horde.system.derived.meleeTargets, 8);
  assert.equal(horde.system.derived.rangedShots, 3); // floor(40/10) - floor(2/2)
  assert.equal(horde.system.derived.state, "weakened");
});

test("prepareVehicleData учитывает шасси, черты и поломки", () => {
  const walker = {
    type: "vehicle",
    system: {
      size: 2,
      manoeuvrability: 0,
      structure: { value: 15, max: 20 },
      chassis: { type: "walker", spd: 6, spdDamage: 2, strength: 45, unnaturalS: 2 },
      damageStates: ["Тяжёлые Повреждения"]
    },
    items: [
      { type: "vehicleTrait", name: "Многоногая", system: { rating: 1, effects: { spdDamageReduce: 1 } } }
    ]
  };
  prepareVehicleData(walker);
  assert.equal(walker.system.derived.effSpd, 5); // 6 - (2 - 1)
  assert.equal(walker.system.derived.movement.run, 20); // walker: 4 * 5
  assert.equal(walker.system.derived.strengthBonus, 6); // floor(45/10) + 2
  assert.equal(walker.system.derived.damagePenalty, -10);
});

test("prepareStarSystemData суммирует тела, обитаемость и ресурсы улучшений", () => {
  const starSystem = {
    type: "starSystem",
    system: {},
    items: [
      { type: "celestialBody", system: { bodyType: "star", habitability: "inhospitable", resources: {} } },
      {
        type: "celestialBody",
        system: {
          bodyType: "planet",
          habitability: "habitable",
          resources: { ore: 3, tech: 1 },
          improvements: [{ res: { ore: 2, manpower: 1 } }]
        }
      }
    ]
  };
  prepareStarSystemData(starSystem);
  assert.equal(starSystem.system.derived.total, 2);
  assert.equal(starSystem.system.derived.stars, 1);
  assert.equal(starSystem.system.derived.habitable, 1);
  assert.equal(starSystem.system.derived.resources.ore, 5);
  assert.equal(starSystem.system.derived.resources.manpower, 1);
});
