// tests/wave6-integration.test.mjs
// Интеграционные тесты Волны 6: сквозное подключение 6A (Проклятья Легионов, Belisarian Furnace,
// субрасы/Drasii/Discordant, 36 происхождений), 6B (Падение + Protective(X), гравитация веса,
// Oxygen endOfTurn, кликабельные TacticalHazardBehavior) и 6C (Некродермис 1⚙, Бичеватель,
// Мерцающий Сюрикен ignoreIncorporeal).

import test from "node:test";
import assert from "node:assert/strict";

import { collectCharacterModifiers } from "../module/data/derived/character/modifiers.mjs";
import { talentTestMods } from "../module/constants/talent-mechanics.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { startOxygenTracking, resolveHazardCardAction } from "../module/combat/environment-hazards.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { buildScourgeNaturalWeaponData } from "../module/constants/scourge-natural-weapons.mjs";

function makeActor({
  name = "Test",
  race = "astartes",
  subrace = "",
  legion = "",
  world = "",
  items = [],
  flags = {},
  wounds = { value: 20, max: 20, critical: 0 },
  cognition = { value: 5, max: 5 },
  chars = {},
  conditions = {}
} = {}) {
  const defaultChars = {
    ws: { total: 45, base: 45, bonus: 4 },
    bs: { total: 45, base: 45, bonus: 4 },
    s:  { total: 45, base: 45, bonus: 4 },
    t:  { total: 45, base: 45, bonus: 4 },
    ag: { total: 45, base: 45, bonus: 4 },
    int:{ total: 45, base: 45, bonus: 4 },
    per:{ total: 45, base: 45, bonus: 4 },
    wp: { total: 45, base: 45, bonus: 4 },
    fel:{ total: 35, base: 35, bonus: 3 },
    inf:{ total: 35, base: 35, bonus: 3 }
  };
  const mergedChars = {};
  for (const [k, v] of Object.entries(defaultChars)) mergedChars[k] = { ...v, ...(chars[k] || {}) };
  return {
    id: `act-${name}`,
    uuid: `Actor.act-${name}`,
    name,
    type: "character",
    isOwner: true,
    items,
    effects: [],
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      race,
      subrace,
      geneSeed: { legion, chapter: "", lost: [] },
      world,
      characteristics: mergedChars,
      wounds: { ...wounds },
      cognition: { ...cognition },
      fatigue: { value: 0 },
      corruption: { value: 0 },
      conditions: { ...conditions },
      absorption: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, toughnessBonus: mergedChars.t.bonus, envProtective: 0 },
      meleeStance: "standard"
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) { this.flags ??= {}; this.flags[ns] ??= {}; this.flags[ns][key] = val; },
    async unsetFlag(ns, key) { if (this.flags?.[ns]) delete this.flags[ns][key]; },
    async update(patch) {
      for (const [path, val] of Object.entries(patch || {})) {
        const parts = path.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] ??= {}; cur = cur[parts[i]]; }
        cur[parts[parts.length - 1]] = val;
      }
    }
  };
}

test("Wave 6A integration: Legion Curse (Blood Angels Red Thirst) + Necro Reactions + Oxygen pill wired into modifiers & active-buffs", async () => {
  const meshImplant = {
    id: "imp1",
    name: "Reactive Necrodermis Mesh / Реактивная Сетка Некродермиса",
    type: "implant",
    flags: { "warhammer-dbc": { installed: true } },
    system: { category: "necrodermis", quality: "common" }
  };
  const marine = makeActor({
    name: "BA",
    race: "astartes",
    legion: "IX",
    flags: { legionCurseActive: true },
    items: [meshImplant]
  });

  const ctx = {
    actor: marine, system: marine.system, actorType: "character",
    items: marine.items, itemsById: new Map(marine.items.map(i => [i.id, i])),
    buckets: { trait: [], talent: [], installedImplants: [meshImplant], equippedArmor: [], disease: [] },
    chars: marine.system.characteristics, drugCharMods: {}, psyBasePR: 0, psyScaleCurPR: 0,
    preCharBonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 4, fel: 3 }
  };
  collectCharacterModifiers(ctx);
  assert.ok(marine.system.wave6Passives?.curse?.active, "Blood Angels legion curse active in modifiers");
  assert.ok(marine.system.necroReactions?.some(r => r.key === "reactive_necrodermis_mesh"), "Necrodermis reactive action detected");

  await startOxygenTracking(marine, { maxRounds: 5, voidMode: true });
  const buffCtx = {};
  applyActiveBuffsContext(buffCtx, marine, marine.system, marine.items);
  assert.ok(buffCtx.mechanicalStatesList.some(s => s.kind === "legionCurseOff"), "Legion Curse toggle pill shown");
  assert.ok(buffCtx.mechanicalStatesList.some(s => s.kind === "necroReact"), "Necrodermis 1⚙ reaction pill shown");
  assert.ok(buffCtx.mechanicalStatesList.some(s => s.kind === "oxygenStop"), "Oxygen tracker pill shown");

  // Mandrake Drasii testMods wired into talentTestMods
  const mandrake = makeActor({ name: "Drasii", race: "drukhari", subrace: "mandrake" });
  const stealthMods = talentTestMods(mandrake, { skillKey: "stealth" });
  assert.ok(stealthMods.length > 0, "Mandrake Drasii stealth mod wired into talentTestMods");

  // Primaris Belisarian Furnace auto-triggers inside applyDamageToActor when hit drops to <= floor(max/2)
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevFoundry = globalThis.foundry;
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.game = { combat: { round: 1 }, settings: { get: () => false } };
  globalThis.foundry = { utils: { randomID: () => "id1" } };
  try {
    const primaris = makeActor({
      name: "Primaris",
      race: "astartes",
      subrace: "primaris",
      wounds: { value: 20, max: 20, critical: 0 }
    });
    await applyDamageToActor(primaris, { rawDamage: 16, penetration: 0, damageType: "impact", hitLocation: "Торс" });
    assert.equal(primaris.system.wounds.value, 8, "Primaris took 12 net damage (16 - 4 T.b = 12, 20 -> 8)");
    assert.equal(primaris.flags["warhammer-dbc"].belisarianUsed, true, "Belisarian Furnace triggered at heavy wound (8 <= 10)");
    assert.equal(primaris.flags["warhammer-dbc"].belisarianState?.active, true, "Belisarian Furnace active state recorded");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.foundry = prevFoundry;
  }
});

test("Wave 6B integration: Oxygen ticks in endOfTurn & hazard card button passes environmental:true waking up Protective(X)", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = class { constructor() { this.total = 8; } async evaluate() { return this; } };
  globalThis.game = { combat: { round: 1 }, settings: { get: () => true } };

  try {
    const actor = makeActor({ name: "Explorer", wounds: { value: 20, max: 20, critical: 0 } });
    actor.system.absorption.envProtective = 4; // Protective (4) against environmental damage!
    await startOxygenTracking(actor, { maxRounds: 3, voidMode: true });
    await endOfTurn(actor);
    assert.equal(actor.flags["warhammer-dbc"].oxygen.cur, 2, "Oxygen decremented 3 -> 2 at endOfTurn");

    // Hazard damage = 8, T.b = 4 + envProtective = 4 => 8 total soak => 0 net damage!
    const hazRes = await resolveHazardCardAction({
      hazardAction: "damage",
      damage: "1d10",
      damageType: "energy",
      penetration: "0",
      environmental: "1",
      hazardLabel: "Кислотный туман"
    }, { targetActor: actor, forcedDamageRoll: 8, silent: true });
    assert.equal(hazRes.ok, true);
    assert.equal(actor.system.wounds.value, 20, "Protective (4) soaked environmental hazard damage cleanly");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
  }
});

test("Wave 6C integration: Shimmering Shuriken ammo sets ignoreShield + ignoreIncorporeal and pierces Incorporeal target; Scourge bioimplant builds natural weapon", () => {
  const shimmerAmmo = AMMO_LIBRARY.find(a => /Мерцающ[а-яё]*\s+Сюрикен|Shimmering\s+Shuriken/i.test(a.name || ""));
  assert.ok(shimmerAmmo, "Shimmering Shuriken exists in AMMO_LIBRARY");
  const ammoItem = { id: "am1", name: shimmerAmmo.name, type: "ammo", system: { ...shimmerAmmo.system } };
  const weapon = {
    id: "w1", name: "Сюрикен-катапульта", type: "weapon",
    system: { weaponClass: "basic", weaponType: "shuriken", damage: "1d10+4", damageType: "rending", penetration: 2, loadedAmmoId: "am1", weaponProps: [] }
  };
  const shooter = makeActor({ name: "Eldar", race: "azuriane", items: [weapon, ammoItem] });
  const prof = buildAttackProfile(shooter, weapon, "single", {});
  assert.equal(prof.wp.ignoreShield, true, "Shimmering Shuriken sets ignoreShield");
  assert.equal(prof.tfx.ignoreIncorporeal, true, "Shimmering Shuriken sets ignoreIncorporeal");

  // Incorporeal target takes damage when ignoreIncorporeal: true!
  const ghost = makeActor({
    name: "Ghost",
    items: [{ id: "tr1", type: "trait", name: "Incorporeal / Бесплотный", system: {} }]
  });
  const blocked = calculateDamageAbsorption(ghost, { rawDamage: 12, penetration: 0, damageType: "rending", hitLocation: "Торс" });
  assert.equal(blocked.netDamage, 0, "Ordinary attack blocked by Incorporeal");
  const pierced = calculateDamageAbsorption(ghost, { rawDamage: 12, penetration: 0, damageType: "rending", hitLocation: "Торс", ignoreIncorporeal: true });
  assert.ok(pierced.netDamage > 0, "ignoreIncorporeal ammo pierces Incorporeal target!");

  // Scourge bioimplant natural weapon builder
  const beak = { id: "bi1", name: "Hawk's Beak / Ястребиный Клюв", type: "implant", system: { category: "bioimplant" } };
  const wpnData = buildScourgeNaturalWeaponData(beak);
  assert.ok(wpnData && wpnData.type === "weapon" && wpnData.flags["warhammer-dbc"].grantedByImplantId === "bi1");
});
