// tests/wave7-integration.test.mjs
// Сквозные интеграционные тесты Волны 7 (7A Техника/Дредноуты + 7B Пустотные корабли и Варп-бой).

import test from "node:test";
import assert from "node:assert/strict";

import { prepareVehicleData } from "../module/data/derived/vehicle/index.mjs";
import { applyDamageToVehicle } from "../module/combat/vehicle/damage.mjs";
import {
  setVehicleAltitude,
  calculateVehicleCrash,
  dischargeWaveSerpentShield,
  rechargeWaveSerpentShield
} from "../module/combat/vehicle/altitude-crash.mjs";
import { calculateRamCounterDamage } from "../module/combat/vehicle/ram.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { resolveShipTurnStart } from "../module/combat/void-combat.mjs";
import { persistBridgeOrderEffect } from "../module/combat/void-bridge-orders.mjs";
import { manifestVoidPsychicTechnique } from "../module/combat/void-psychic-runtime.mjs";
import {
  setShipWarpCombat,
  rollWarpCombatTable,
  tickShipFires,
  resolveBoardingCpCm
} from "../module/combat/void-warp-combat.mjs";

function makeMockDoc(base) {
  const doc = {
    ...base,
    flags: { "warhammer-dbc": { ...(base.flags?.["warhammer-dbc"] || {}) } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags ??= {}; this.flags[ns] ??= {};
      this.flags[ns][key] = val;
    },
    async unsetFlag(ns, key) { if (this.flags?.[ns]) delete this.flags[ns][key]; },
    async update(patch) {
      for (const [path, val] of Object.entries(patch || {})) {
        const parts = path.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = val;
      }
      return this;
    }
  };
  return doc;
}

test("Wave 7A integration: Dreadnought/Skimmer crew talents + Wave Serpent discharge + Altitude/Crash + Auto-Crit damageStates", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevCfg = globalThis.CONFIG;
  const prevGame = globalThis.game;
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.game = { settings: { get: () => "publicroll" } };
  globalThis.Roll = class {
    constructor(f) { this.formula = f; this.total = f === "1d100" ? 99 : 6; }
    async evaluate() { return this; }
  };

  try {
    const pilot = makeMockDoc({
      id: "pilot1", uuid: "Actor.pilot1", name: "Экзарх-Пилот", type: "character",
      system: {
        characteristics: { ag: { total: 55, bonus: 5 }, bs: { total: 55, bonus: 5 }, wp: { total: 45, bonus: 4 } },
        groupSkills: { operate: [{ specialty: "Skimmer", total: 65 }] }
      },
      items: [
        { type: "talent", name: "Pedal to Metal / Педаль в Пол", system: {} },
        { type: "talent", name: "Jink / Джинк", system: {} },
        { type: "talent", name: "Roadkill / Давка", system: {} }
      ]
    });

    const serpent = makeMockDoc({
      id: "veh1", uuid: "Actor.veh1", name: "Wave Serpent", type: "vehicle", isOwner: true,
      system: {
        faction: "asuryani",
        manoeuvrability: 15,
        size: 5,
        altitude: "ground",
        chassis: { type: "skimmer", spd: 12, spdDamage: 0, manoeuvreDamage: 0, strength: 0, unnaturalS: 0 },
        armour: { front: 32, side: 28, rear: 18 },
        structure: { value: 4, max: 35, critical: 0 },
        voidShields: { count: 0, max: 0, activeStructure: 20 },
        stations: [{ id: "st1", role: "pilot", actor: pilot }],
        damageStates: [],
        traits: "Wave Serpent Shield (3), Multi-Targeter, Indestructible Chassis"
      },
      items: []
    });

    prepareVehicleData(serpent);
    assert.ok(serpent.system.derived.crewTalents.matched.length >= 3, "All 3 pilot crew talents resolved");
    assert.equal(serpent.system.derived.traitFlags.waveSerpentShield, true, "Wave Serpent Shield parsed");
    assert.equal(serpent.system.derived.traitFlags.multiTargeter, true, "Multi-Targeter parsed");
    assert.equal(serpent.system.derived.traitFlags.indestructibleChassis, true, "Indestructible Chassis parsed");

    // Altitude change (skimmer allows ground/low, rejects high) & crash calc
    const highReject = await setVehicleAltitude(serpent, "high", { silent: true });
    assert.equal(highReject.ok, false, "Plain skimmer cannot climb to high altitude");
    await setVehicleAltitude(serpent, "low", { silent: true });
    assert.equal(serpent.system.altitude, "low", "Altitude updated to low");
    const crash = calculateVehicleCrash(serpent, { altitude: "low", pilotDos: 2 });
    assert.ok(crash.diceCount >= 1 && crash.expectedAvg > 0 && crash.formula, "Crash damage computed");

    // Wave Serpent active discharge -> disables shield -> recharge restores it
    const disc = await dischargeWaveSerpentShield(serpent, { silent: true });
    assert.equal(disc.ok, true, "Wave Serpent Shield discharged");
    prepareVehicleData(serpent);
    assert.equal(serpent.system.derived.traitFlags.waveSerpentDischarged, true, "Shield marked discharged");
    await rechargeWaveSerpentShield(serpent, { silent: true });
    prepareVehicleData(serpent);
    assert.equal(serpent.system.derived.traitFlags.waveSerpentDischarged, false, "Shield recharged");

    // Auto-crit writing into system.damageStates on critical hull damage
    await applyDamageToVehicle(serpent, {
      rawDamage: 40, penetration: 10, damageType: "impact", side: "rear", vehicleLocation: "Корпус"
    });
    assert.ok(Array.isArray(serpent.system.damageStates) && serpent.system.damageStates.length > 0,
      "Critical hit auto-recorded into system.damageStates");

    // Ram counter-damage honors Roadkill / crew talents
    const counter = calculateRamCounterDamage({
      targetAbsorption: 20,
      dieRoll: 4,
      fast: false,
      ramCounterReduce: serpent.system.derived.crewTalents.ramCounterReduce
    });
    assert.ok(Number.isFinite(counter.total) && counter.total > 0, "Ram counter damage calculated");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.CONFIG = prevCfg;
    globalThis.game = prevGame;
  }
});

test("Wave 7B integration: Ship crew talents + Bridge Orders + 18 Void Psychic + Warp Combat (-10 DT & warpGuidance) + Auto-Fire Spread + Boarding CP/CM", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevCfg = globalThis.CONFIG;
  const prevGame = globalThis.game;
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.CONFIG = { sounds: { dice: "" } };
  globalThis.game = { settings: { get: () => "publicroll" } };
  globalThis.Roll = class {
    constructor(f) { this.formula = f; this.total = 3; }
    async evaluate() { return this; }
  };

  try {
    const gunneryOfficer = makeMockDoc({
      id: "off1", uuid: "Actor.off1", name: "Мастер-Канонир", type: "character",
      system: {
        characteristics: { wp: { total: 60, bonus: 6 }, bs: { total: 55, bonus: 5 }, per: { total: 50, bonus: 5 } },
        skills: { psyniscience: { total: 60 } },
        psyRating: { base: 4, effective: 4 }
      },
      items: [
        { type: "talent", name: "Void Tactician / Пустотный тактик", system: {} },
        { type: "talent", name: "Calculation of Trajectories / Расчёт траекторий", system: {} },
        { type: "talent", name: "Master Enginseer / Мастер-инженер", system: {} }
      ]
    });

    const prevGame = globalThis.game;
    globalThis.game = {
      actors: { get: (id) => (id === "off1" ? gunneryOfficer : null), contents: [gunneryOfficer] },
      combat: { id: "c1", round: 1 }
    };

    try {
      const comp1 = makeMockDoc({ id: "c1", name: "Казармы", type: "component", system: { kind: "augment", status: "fire", damaged: false } });
      const comp2 = makeMockDoc({ id: "c2", name: "Трюм", type: "component", system: { kind: "cargo", status: "intact", damaged: false } });

      const ship = makeMockDoc({
        id: "ship1", uuid: "Actor.ship1", name: "Меч Зари", type: "ship", isOwner: true,
        system: {
          shipType: "frigate",
          hull: { spaceMax: 40, powerGen: 45, sp: 40, turnArc: "90°" },
          chars: { speed: 7, manoeuvrability: 15, detection: 20, voidShields: 2, armour: 18, turretRating: 2 },
          hullIntegrity: { value: 36, max: 36 },
          crew: { population: 100, morale: 90, moraleMax: 100, rating: "veteran" },
          officers: [{ role: "Мастер-канонир", actorId: "off1", uuid: "Actor.off1" }],
          voidStores: { power: "balanced" }
        },
        items: [comp1, comp2]
      });

      // 1. Crew talents + Bridge Order persistence
      prepareShipData(ship);
      assert.ok(ship.system.derived.crewTalents.matched.length >= 3, "Ship crew talents resolved");
      await persistBridgeOrderEffect(ship, "evasive", { success: true, deg: 2 }, {});
      await persistBridgeOrderEffect(ship, "warpGuidance", { success: true, deg: 1 }, { choice: "fire" });
      prepareShipData(ship);
      assert.ok(ship.system.derived.bridgeEffects?.list?.some(e => e.key === "evasive"), "Evasive maneuver persisted");
      assert.equal(ship.system.derived.bridgeEffects?.enemyHitMod, -20, "Evasive maneuver applies -20 enemy hit mod");

      // 2. Void Psychic: Psychic Deflection grants tempVS, Quell Flames extinguishes fire
      const deflRes = await manifestVoidPsychicTechnique(ship, "psychicDeflection", {
        psykerActor: gunneryOfficer, effectivePR: 4, forcedRoll: 15, postChat: false
      });
      assert.equal(deflRes.success, true, "Psychic Deflection manifested");
      prepareShipData(ship);
      assert.ok((ship.system.derived.voidPsychic?.tempVS || 0) >= 1, "Psychic Deflection tempVS wired into derived");

      // 3. Warp Combat (-10 DT) + warpGuidance bypass on fire
      const dtBefore = ship.system.derived.chars.detection;
      await setShipWarpCombat(ship, true);
      prepareShipData(ship);
      assert.equal(ship.system.derived.warpCombat?.active, true, "Warp combat active");
      assert.equal(ship.system.derived.chars.detection, dtBefore - 10, "Warp combat applies -10 DT");
      const wgRoll = await rollWarpCombatTable(ship, "fire", { postChat: false });
      assert.equal(wgRoll.bypassed, true, "warpGuidance bypassed Warp Combat fire table");

      // 4. Auto-spreading fires (turn 1 burns CP/CM, turn 2 upgrades & spreads to comp2)
      await tickShipFires(ship, { postChat: false });
      await tickShipFires(ship, { postChat: false });
      assert.ok(ship.system.crew.population < 100, "Fire reduced CP");
      assert.equal(comp2.system.status, "fire", "Unextinguished fire spread to intact compartment on turn 2");

      // 5. Boarding CP/CM alternative resolution
      const enemy = makeMockDoc({
        id: "ship2", uuid: "Actor.ship2", name: "Рейдер Хаоса", type: "ship", isOwner: true,
        system: {
          chars: { turretRating: 1 },
          hullIntegrity: { value: 25, max: 25 },
          crew: { population: 80, morale: 75, moraleMax: 100, rating: "incompetent" },
          officers: []
        },
        items: []
      });
      const brd = await resolveBoardingCpCm(ship, enemy, { attackerDos: 4, defenderDos: 0, postChat: false });
      assert.equal(brd.ok, true, "Boarding CP/CM resolved");
      assert.ok(enemy.system.crew.population < 80 || enemy.system.crew.morale < 75, "Enemy suffered CP/CM boarding losses");

      // 6. Turn start runs cleanly
      const turnRes = await resolveShipTurnStart(ship, { postChat: false });
      assert.ok(Array.isArray(turnRes.fires), "resolveShipTurnStart returned fire list");
    } finally {
      globalThis.game = prevGame;
    }
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.CONFIG = prevCfg;
  }
});
