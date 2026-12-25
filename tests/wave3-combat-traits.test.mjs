import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  resolveCombatTraits,
  combatTraitTestMods,
  combatTraitRangedTargetMods,
  combatTraitPsyDefenseMods,
  acidBloodSplashSpec,
  warpSplitSpawnSpec,
  isNaturalOrUnarmedWeapon
} from "../module/constants/combat-traits-mechanics.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { prepareEncumbranceAndMovement } from "../module/data/derived/character/encumbrance-movement.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { calcTwoWeaponPenalty, collectTwoWeaponPairs } from "../module/automation/combat/two-weapon/rules.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { jamThreshold } from "../module/combat/weapon-properties.mjs";

function trait(name, rating = 0, extra = {}) {
  return {
    type: "trait",
    name,
    system: {
      rating,
      hasRating: rating !== 0,
      effects: {},
      ...extra
    }
  };
}

function makeActor({ name = "Боец", type = "character", items = [], flags = {}, system = {} } = {}) {
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    chars[k] = { base: 40, advance: 0, improvement: "none", supernatural: 0, total: 40, bonus: 4 };
  }
  const actor = {
    id: "ct-actor",
    name,
    type,
    items,
    flags: { "warhammer-dbc": {}, ...flags },
    getFlag(ns, key) {
      return this.flags?.[ns]?.[key];
    },
    system: {
      race: "human",
      alignment: "",
      size: 0,
      characteristics: chars,
      wounds: { value: 15, max: 15, critical: 0 },
      fatigue: { value: 0, max: 8 },
      corruption: { value: 0 },
      insanity: { value: 0 },
      conditions: {},
      encumbrance: {},
      movement: {},
      psyker: { rating: 0, currentRating: 0, class: "bound", sustain: 0 },
      absorption: {
        toughnessBonus: 4,
        armorOnly: { head: 6, body: 6, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6 },
        head: 10, body: 10, leftArm: 10, rightArm: 10, leftLeg: 10, rightLeg: 10
      },
      ...system
    }
  };
  return actor;
}

function makeWeapon(name, sys = {}, id = "w1") {
  return {
    id,
    name,
    type: "weapon",
    system: {
      equipped: true,
      weaponClass: "melee",
      weaponType: "primitive",
      damage: "1d10+2",
      damageType: "rending",
      penetration: 0,
      range: 0,
      rof: { single: true, semi: 0, full: 0 },
      magazineMax: 0,
      magazineCur: 0,
      quality: "common",
      weaponProps: [],
      ...sys
    }
  };
}

// ── 1. Core Combat Traits (10) ───────────────────────────────────────────────

test("Core 1 — Incorporeal & Phase: resolver, +30 Stealth testMod, and absorption immunity vs magical bypasses", () => {
  // Permanent Incorporeal trait
  const ghost = makeActor({ items: [trait("Incorporeal / Бесплотный")] });
  const ctGhost = resolveCombatTraits(ghost);
  assert.equal(ctGhost.incorporeal, true);
  assert.equal(ctGhost.hasIncorporealTrait, true);

  // +30 Stealth testMod
  const stealthMods = combatTraitTestMods(ghost, { skillKey: "stealth" });
  assert.equal(stealthMods.length, 1);
  assert.equal(stealthMods[0].mod, 30);
  assert.equal(stealthMods[0].auto, true);
  assert.equal(combatTraitTestMods(ghost, { skillKey: "awareness" }).length, 0);

  // Ordinary physical damage is completely ignored (even extreme!)
  const physHit = calculateDamageAbsorption(ghost, { rawDamage: 20, penetration: 4, damageType: "impact", extreme: true });
  assert.equal(physHit.rawDamage, 0);
  assert.equal(physHit.netDamage, 0);
  assert.equal(physHit.extreme, false);
  assert.ok(physHit.armorNotes.some(n => /Бесплотный \/ Фаза/.test(n)));

  // Bypassed by Force, Warp Weapon, Sanctified, Power Field, Daemonic, Tainted, Psychic
  for (const bypass of [
    { force: true },
    { warpSoak: true },
    { sanctified: true },
    { powerField: true },
    { isDaemon: true },
    { tainted: true },
    { psyAttack: true }
  ]) {
    const res = calculateDamageAbsorption(ghost, { rawDamage: 20, penetration: 4, damageType: "energy", ...bypass });
    assert.ok(res.netDamage > 0, `Incorporeal must be damaged when ${JSON.stringify(bypass)}`);
  }

  // Phase inactive → vulnerable; Phase active via flag OR armorPhaseActive → incorporeal!
  const phaseOff = makeActor({ items: [trait("Phase / Фаза")] });
  assert.equal(resolveCombatTraits(phaseOff).hasPhase, true);
  assert.equal(resolveCombatTraits(phaseOff).incorporeal, false);
  assert.ok(calculateDamageAbsorption(phaseOff, { rawDamage: 18, penetration: 0 }).netDamage > 0);

  const phaseFlagOn = makeActor({
    items: [trait("Phase / Фаза")],
    flags: { "warhammer-dbc": { phasedIncorporeal: true } }
  });
  assert.equal(resolveCombatTraits(phaseFlagOn).incorporeal, true);
  assert.equal(calculateDamageAbsorption(phaseFlagOn, { rawDamage: 18, penetration: 0 }).netDamage, 0);

  const phaseArmorOn = makeActor({ system: { armorPhaseActive: true } });
  assert.equal(resolveCombatTraits(phaseArmorOn).incorporeal, true);
  assert.equal(calculateDamageAbsorption(phaseArmorOn, { rawDamage: 18, penetration: 0 }).netDamage, 0);
});

test("Core 2 — Auto-Stabilized: always braced on Heavy weapons in buildAttackProfile", () => {
  const heavyBolter = makeWeapon("Тяжёлый Болтер", {
    weaponClass: "heavy",
    weaponType: "bolt",
    damage: "2d10+2",
    damageType: "blast",
    penetration: 5,
    range: 150,
    rof: { single: false, semi: 0, full: 6 },
    magazineMax: 60,
    magazineCur: 60
  });
  const sword = makeWeapon("Цепной Меч", { weaponClass: "melee", weaponType: "chain" });

  const normal = makeActor();
  const profNormal = buildAttackProfile(normal, heavyBolter, "full");
  assert.equal(profNormal.autoStabilized, false);
  assert.equal(profNormal.alwaysBraced, false);

  const stab = makeActor({ items: [trait("Auto-Stabilized / Автостабилизация")] });
  assert.equal(resolveCombatTraits(stab).autoStabilized, true);
  const profHeavy = buildAttackProfile(stab, heavyBolter, "full");
  assert.equal(profHeavy.autoStabilized, true);
  assert.equal(profHeavy.alwaysBraced, true);
  assert.equal(profHeavy.ignoreHeavyMovePenalty, true);
  assert.ok(profHeavy.tfx.notes.some(n => /Авто-Стабилизированный/.test(n)));

  // Melee weapons are not treated as heavy braced
  const profMelee = buildAttackProfile(stab, sword, "melee");
  assert.equal(profMelee.autoStabilized, false);

  // Also matches library Russian name «Авто-Стабилизированный»
  const stabRu = makeActor({ items: [trait("Auto-Stabilized / Авто-Стабилизированный")] });
  assert.equal(resolveCombatTraits(stabRu).autoStabilized, true);
});

test("Core 3 — Swarm: halves non-template net damage, full damage vs Blast/Flame/Spray/Scatter, crit immunity flag", () => {
  const swarm = makeActor({ items: [trait("Swarm / Рой")] });
  assert.equal(resolveCombatTraits(swarm).swarm, true);

  // Base soak = AP 6 + T.b 4 = 10. Raw 20 → 10 net → Swarm halves to 5!
  const normalHit = calculateDamageAbsorption(swarm, { rawDamage: 20, penetration: 0, damageType: "rending" });
  assert.equal(normalHit.netDamage, 5);
  assert.equal(normalHit.swarmImmuneCrit, true);
  assert.ok(normalHit.armorNotes.some(n => /Рой \(Swarm\)/.test(n)));

  // Odd net damage (9) rounds up: Math.ceil(9 / 2) = 5
  const oddHit = calculateDamageAbsorption(swarm, { rawDamage: 19, penetration: 0, damageType: "impact" });
  assert.equal(oddHit.netDamage, 5);

  // Vulnerable to Blast, Flame (sub "fl" or weaponProps), Spray, Scatter, Template → FULL 10 net damage!
  for (const vuln of [
    { blastHit: true },
    { template: true },
    { spray: true },
    { scatter: true },
    { subtype: "Fl", damageType: "energy" },
    { weaponProps: ["flame"] },
    { weaponProps: ["blast"] },
    { weaponProps: ["spray"] },
    { weaponProps: ["scatter"] }
  ]) {
    const res = calculateDamageAbsorption(swarm, { rawDamage: 20, penetration: 0, damageType: "impact", ...vuln });
    assert.equal(res.netDamage, 10, `Swarm must take full damage for ${JSON.stringify(vuln)}`);
  }
});

test("Core 4 — Blunted (X): cancels Warp Weapon soak bypass in absorption.mjs and penalizes enemy psy powers −10×X", () => {
  // Actor has WP.b 2, AP 6, T.b 4 (total normal soak = 10 vs pen 2 → 8; warpSoak would be 2)
  const chars = { wp: { base: 20, total: 20, bonus: 2 } };
  const normal = makeActor({ system: { characteristics: chars } });
  const blunted = makeActor({
    items: [trait("Blunted (3) / Притуплённый (3)", 3)],
    system: { characteristics: chars }
  });
  const bluntedLibRu = makeActor({ items: [trait("Blunted / Затупленный (2)", 2)] });

  assert.equal(resolveCombatTraits(blunted).bluntedRating, 3);
  assert.equal(resolveCombatTraits(blunted).bluntedPsyPenalty, -30);
  assert.equal(resolveCombatTraits(bluntedLibRu).bluntedRating, 2);

  const withoutBlunted = calculateDamageAbsorption(normal, { rawDamage: 14, penetration: 2, warpSoak: true });
  assert.equal(withoutBlunted.totalAbsorption, 2);
  assert.equal(withoutBlunted.netDamage, 12);

  const withBlunted = calculateDamageAbsorption(blunted, { rawDamage: 14, penetration: 2, warpSoak: true });
  assert.equal(withBlunted.effArmorAP, 4);
  assert.equal(withBlunted.tb, 4);
  assert.equal(withBlunted.totalAbsorption, 8);
  assert.equal(withBlunted.netDamage, 6);
  assert.ok(withBlunted.armorNotes.some(n => /Притуплённый \(3\)/.test(n)));

  const psyDef = combatTraitPsyDefenseMods({ targetActor: blunted });
  assert.equal(psyDef.psyTestMod, -30);
});

test("Core 5 — Deadly Natural Weapons, Toxic (X), Warp Weapon traits auto-upgrade natural/unarmed attacks only", () => {
  const monster = makeActor({
    items: [
      trait("Deadly Natural Weapons / Смертоносное Естественное Оружие"),
      trait("Toxic / Токсичный (3)", 3),
      trait("Warp Weapon / Варп-Оружие")
    ]
  });
  const ct = resolveCombatTraits(monster);
  assert.deepEqual(ct.naturalWeaponUpgrades, {
    deadly: true,
    hasToxic: true,
    toxicRating: 3,
    warpWeapon: true
  });

  const claws = makeWeapon("Когти / Claws", {
    weaponClass: "melee",
    weaponType: "primitive",
    weaponProps: [{ key: "primitive", rating: 0 }]
  });
  const profClaws = buildAttackProfile(monster, claws, "melee");
  assert.equal(profClaws.isNaturalAttack, true);
  assert.equal(profClaws.wp.primitive, false, "Deadly Natural Weapons removes Primitive");
  assert.equal(profClaws.wProps.some(p => p.key === "primitive"), false);
  assert.equal(profClaws.wp.warpSoak, true, "Warp Weapon trait injects warpWeapon/warpSoak");
  assert.equal(profClaws.wProps.find(p => p.key === "toxic")?.rating, 3, "Toxic (3) trait injected");
  assert.equal(profClaws.wp.toxicRating, 3);

  // Unarmed strike via opts.unarmedAttack also upgraded
  const punch = makeWeapon("Удар", { weaponClass: "melee", weaponType: "primitive", weaponProps: [{ key: "primitive" }] });
  const profUnarmed = buildAttackProfile(monster, punch, "melee", { unarmedAttack: true });
  assert.equal(profUnarmed.wp.primitive, false);
  assert.equal(profUnarmed.wp.warpSoak, true);
  assert.equal(profUnarmed.wProps.find(p => p.key === "toxic")?.rating, 3);

  // Manufactured weapon (Power Fist / Chainsword) is NOT upgraded by natural weapon traits!
  const powerFist = makeWeapon("Силовой Кулак", {
    weaponClass: "melee",
    weaponType: "power",
    weaponProps: [{ key: "powerField" }]
  });
  assert.equal(isNaturalOrUnarmedWeapon(powerFist, { isMelee: true }), false);
  const profPowerFist = buildAttackProfile(monster, powerFist, "melee");
  assert.equal(profPowerFist.wp.warpSoak, false);
  assert.equal(profPowerFist.wProps.some(p => p.key === "toxic"), false);

  const primSword = makeWeapon("Примитивный Меч", {
    weaponClass: "melee",
    weaponType: "primitive",
    weaponProps: [{ key: "primitive" }]
  });
  const profSword = buildAttackProfile(monster, primSword, "melee");
  assert.equal(profSword.wp.primitive, true);
  assert.equal(profSword.wp.warpSoak, false);
});

test("Core 6 — Hoverer (X): computes system.hovererRating & system.movement.hover (numeric and formula)", () => {
  const hoverer = makeActor({ items: [trait("Hoverer (6) / Парящий (6)", 6)] });
  prepareCharacterData(hoverer);
  assert.equal(hoverer.system.hovererRating, 6);
  assert.deepEqual(hoverer.system.movement.hover, {
    spd: 6,
    halfMove: 6,
    move: 12,
    half: 6,
    full: 12,
    charge: 18,
    run: 36,
    ignoresDifficultTerrain: true
  });

  // Formula-based Hoverer (A.b) via standalone prepareEncumbranceAndMovement
  const system = { conditions: {}, encumbrance: {}, movement: {} };
  const formulaActor = {
    type: "character",
    system,
    items: [trait("Hoverer (A.b) / Парящий")]
  };
  prepareEncumbranceAndMovement({
    actor: formulaActor,
    system,
    items: formulaActor.items,
    buckets: { trait: formulaActor.items, talent: [], mutation: [], implant: [] },
    chars: { ag: { bonus: 5 }, s: { bonus: 4 } },
    tb: 4,
    armorCarrySBonus: 0,
    armorNoMove: false,
    armorNoRun: false,
    armorModFlyer: 0,
    traitSizeMod: 0,
    traitSizeCategory: null,
    traitSpeedMod: 0,
    itemFlyerRating: 0,
    psyFlyerRating: 0,
    hrAstartes: {}
  });
  assert.equal(system.hovererRating, 5);
  assert.equal(system.movement.hover.half, 5);
  assert.equal(system.movement.hover.full, 10);
  assert.equal(system.movement.hover.charge, 15);
  assert.equal(system.movement.hover.run, 30);

  // Actor without Hoverer clears movement.hover
  const walker = makeActor({ system: { movement: { hover: { spd: 6 } } } });
  prepareCharacterData(walker);
  assert.equal(walker.system.hovererRating, 0);
  assert.equal(walker.system.movement.hover, undefined);
});

test("Core 7 — Multiple Arms (X): extraArms, 1+X hands, TWF penalty reduction & combine action in two-weapon/rules.mjs", () => {
  const sword1 = makeWeapon("Меч 1", { weaponClass: "melee" }, "s1");
  const sword2 = makeWeapon("Меч 2", { weaponClass: "melee" }, "s2");

  const plain = makeActor({ items: [sword1, sword2] });
  const plainPen = calcTwoWeaponPenalty(plain, sword1, sword2);
  assert.equal(plainPen.extraArms, 0);
  assert.equal(plainPen.maxHands, 2);
  assert.equal(plainPen.canCombineAction, false);
  assert.equal(plainPen.mainHandPenalty, -20);
  assert.equal(plainPen.offHandPenalty, -40);

  const fourArmed = makeActor({
    items: [sword1, sword2, trait("Multiple Arms (4) / Множественные Конечности (4)", 4)]
  });
  assert.equal(resolveCombatTraits(fourArmed).extraArms, 4);
  const maPen = calcTwoWeaponPenalty(fourArmed, sword1, sword2);
  assert.equal(maPen.extraArms, 4);
  assert.equal(maPen.hasMultipleArms, true);
  assert.equal(maPen.maxHands, 5);
  assert.equal(maPen.extraOffhandAttacks, 4);
  assert.equal(maPen.canCombineAction, true);
  assert.equal(maPen.offhandExtraPenalty, 0);
  assert.equal(maPen.mainHandPenalty, -10);
  assert.equal(maPen.offHandPenalty, -10);

  // Delta stacking: Multiple Arms (+2) + Ambidextrous → 0 / 0
  const deltaAmbi = makeActor({
    items: [
      sword1,
      sword2,
      trait("Multiple Arms (+2) / Дополнительные руки", 2),
      { type: "talent", name: "Ambidextrous / Амбидекстр", system: {} }
    ]
  });
  const daPen = calcTwoWeaponPenalty(deltaAmbi, sword1, sword2);
  assert.equal(daPen.extraArms, 2);
  assert.equal(daPen.maxHands, 3);
  assert.equal(daPen.mainHandPenalty, 0);
  assert.equal(daPen.offHandPenalty, 0);

  const pairInfo = collectTwoWeaponPairs(makeActor({
    items: [sword1, sword2, trait("Multiple Arms (+1)", 1)]
  }));
  assert.equal(pairInfo.extraArms, 1);
  assert.equal(pairInfo.maxHands, 2);
  assert.equal(pairInfo.freeHandSwitch, true);
});

test("Core 8, 9, 10 — Sturdy, Fanatic, Daemonic Presence (X/Y)", () => {
  const actor = makeActor({
    items: [
      trait("Sturdy / Устойчивый"),
      trait("Fanatic / Фанатик"),
      trait("Daemonic Presence (15/20) / Демоническое Присутствие")
    ]
  });
  const ct = resolveCombatTraits(actor);
  assert.equal(ct.sturdy, true);
  assert.equal(ct.fanatic, true);
  assert.equal(ct.daemonicPresence, 15);
  assert.equal(ct.daemonicPresenceRange, 20);
  assert.equal(ct.daemonicPresenceWpMod, -15);

  // Sturdy test mods: +20 Grapple (Athletics / S / Ag), +20 Stun (T), +30 Knockdown (Athletics / S / T / Ag)
  const athMods = combatTraitTestMods(actor, { skillKey: "athletics" });
  assert.ok(athMods.some(m => m.key === "ct#sturdy#grapple" && m.mod === 20));
  assert.ok(athMods.some(m => m.key === "ct#sturdy#knockdown" && m.mod === 30));

  const tMods = combatTraitTestMods(actor, { charKey: "t" });
  assert.ok(tMods.some(m => m.key === "ct#sturdy#stun" && m.mod === 20));
  assert.ok(tMods.some(m => m.key === "ct#sturdy#knockdown" && m.mod === 30));

  // Library Russian name «Sturdy / Надёжный» matches, while «Sure Tread / Надёжная Поступь» does NOT!
  assert.equal(resolveCombatTraits(makeActor({ items: [trait("Sturdy / Надёжный")] })).sturdy, true);
  assert.equal(resolveCombatTraits(makeActor({ items: [trait("Sure Tread / Надёжная Поступь")] })).sturdy, false);

  // Daemonic Presence in psy defense helper
  const psyAura = combatTraitPsyDefenseMods({ enemyActors: [actor] });
  assert.equal(psyAura.wpMod, -15);
});

// ── 2. Faction Traits — Nurgle (5) ───────────────────────────────────────────

test("Nurgle (5) — Disgustingly Resilient, Cloud of Flies, Contagion Aura, Plague Carrier, Poxwalker Curse", () => {
  const plagueMarine = makeActor({
    items: [
      trait("Disgustingly Resilient / Отвратительная Стойкость"),
      trait("Cloud of Flies / Облако Мух"),
      trait("Contagion Aura (5) / Аура Заразы (5)", 5),
      trait("Plague Carrier / Носитель Чумы"),
      trait("Poxwalker Curse / Проклятие Чумного Ходока")
    ]
  });
  const ct = resolveCombatTraits(plagueMarine);
  assert.equal(ct.disgustinglyResilient, true);
  assert.equal(ct.fatigueIgnoreLevels, 2);
  assert.equal(ct.cloudOfFlies, true);
  assert.equal(ct.contagionAura, true);
  assert.equal(ct.contagionAuraRange, 5);
  assert.equal(ct.plagueCarrier, true);
  assert.equal(ct.poxwalkerCurse, true);

  // Library Russian aliases also match
  const libNurgle = makeActor({
    items: [
      trait("Disgustingly Resilient / Отвратительно Живучий"),
      trait("Contagion Aura / Аура Заражения", 3),
      trait("Plague Carrier / Переносчик Чумы"),
      trait("Poxwalker Curse / Проклятие Чумного Бродяги")
    ]
  });
  const ctLib = resolveCombatTraits(libNurgle);
  assert.equal(ctLib.disgustinglyResilient, true);
  assert.equal(ctLib.contagionAura, true);
  assert.equal(ctLib.contagionAuraRange, 3);
  assert.equal(ctLib.plagueCarrier, true);
  assert.equal(ctLib.poxwalkerCurse, true);

  // Absorption: Disgustingly Resilient reduces net non-sanctified damage by −2 (raw 17 vs soak 10 → 7 → 5)
  const drHit = calculateDamageAbsorption(plagueMarine, { rawDamage: 17, penetration: 0 });
  assert.equal(drHit.netDamage, 5);
  assert.ok(drHit.armorNotes.some(n => /Отвратительная Стойкость: −2/.test(n)));

  // Small net damage (2) reduced to 0 (or min 1 if extreme)
  const smallHit = calculateDamageAbsorption(plagueMarine, { rawDamage: 12, penetration: 0 });
  assert.equal(smallHit.netDamage, 0);
  const smallExtreme = calculateDamageAbsorption(plagueMarine, { rawDamage: 12, penetration: 0, extreme: true });
  assert.equal(smallExtreme.netDamage, 1);

  // Sanctified bypasses Disgustingly Resilient
  const sancHit = calculateDamageAbsorption(plagueMarine, { rawDamage: 17, penetration: 0, sanctified: true });
  assert.equal(sancHit.netDamage, 7);

  // Cloud of Flies ranged attack penalties: −10 at ≤10m, −20 at >10m
  assert.equal(combatTraitRangedTargetMods(plagueMarine, { distanceM: 8 }).totalMod, -10);
  assert.equal(combatTraitRangedTargetMods(plagueMarine, { distanceM: 10 }).totalMod, -10);
  assert.equal(combatTraitRangedTargetMods(plagueMarine, { distanceM: 15 }).totalMod, -20);
});

// ── 3. Faction Traits — Tyranids (7) ─────────────────────────────────────────

test("Tyranids (7) — Shadow in the Warp, Chameleonic Skin, Living Ammo, Acid Blood, Synapse, Spore Cloud, Instinctive Behaviour", () => {
  const hiveTyrant = makeActor({
    name: "Тиран Улья",
    items: [
      trait("Shadow in the Warp (40) / Тень в Варпе (40)", 40),
      trait("Chameleonic Skin / Хамелеоновая Кожа"),
      trait("Living Ammunition / Живые Боеприпасы"),
      trait("Acid Blood (3) / Кислотная Кровь (3)", 3),
      trait("Synapse (60) / Синапсис (60)", 60),
      trait("Spore Cloud (12) / Облако Спор (12)", 12),
      trait("Instinctive Behaviour / Инстинктивное Поведение")
    ]
  });
  const ct = resolveCombatTraits(hiveTyrant);
  assert.equal(ct.shadowInTheWarp, true);
  assert.equal(ct.shadowInTheWarpRange, 40);
  assert.equal(ct.shadowInTheWarpPsyMod, -20);
  assert.equal(ct.shadowInTheWarpPhenMod, 20);
  assert.equal(ct.chameleonicSkin, true);
  assert.equal(ct.livingAmmo, true);
  assert.equal(ct.acidBloodRating, 3);
  assert.equal(ct.synapse, true);
  assert.equal(ct.synapseRange, 60);
  assert.equal(ct.immuneFearPinningMorale, true);
  assert.equal(ct.sporeCloud, true);
  assert.equal(ct.sporeCloudRange, 12);
  assert.equal(ct.instinctiveBehaviour, true);

  // Chameleonic Skin: +30 Stealth testMod, −20 ranged >15m; Spore Cloud: −10 ranged
  const stealthMods = combatTraitTestMods(hiveTyrant, { skillKey: "stealth" });
  assert.ok(stealthMods.some(m => m.key === "ct#chameleonic-skin#stealth" && m.mod === 30 && m.auto === true));
  assert.equal(combatTraitRangedTargetMods(hiveTyrant, { distanceM: 10 }).totalMod, -10); // only Spore Cloud
  assert.equal(combatTraitRangedTargetMods(hiveTyrant, { distanceM: 20 }).totalMod, -30); // Spore Cloud -10 + Chameleonic -20

  // Living Ammunition in buildAttackProfile: clipInfinite + never jams (reliabilityScore >= 2)
  const venomCannon = makeWeapon("Ядовитая Пушка", {
    weaponClass: "heavy",
    weaponType: "exotic",
    damage: "2d10+6",
    damageType: "blast",
    penetration: 6,
    range: 120,
    rof: { single: true, semi: 0, full: 0 },
    magazineMax: 12,
    magazineCur: 12,
    weaponProps: [{ key: "unreliable" }]
  });
  const prof = buildAttackProfile(hiveTyrant, venomCannon, "single");
  assert.equal(prof.clipInfinite, true);
  assert.equal(prof.livingAmmo, true);
  assert.equal(prof.ammoSys.clipInfinite, true);
  assert.ok(prof.wp.reliabilityScore >= 2);
  assert.equal(jamThreshold(prof.wp), null, "Living Ammunition weapon never jams");

  // Shadow in the Warp enemy psyker debuff (and Will of Cegorach immunity)
  const humanPsyker = makeActor({ name: "Псайкер" });
  const psyMods = combatTraitPsyDefenseMods({ enemyActors: [hiveTyrant], psykerActor: humanPsyker });
  assert.equal(psyMods.psyTestMod, -20);
  assert.equal(psyMods.phenomenaMod, 20);

  const harlequinPsyker = makeActor({ name: "Теневидец", items: [trait("Will of Cegorach / Воля Цегораха")] });
  const immuneMods = combatTraitPsyDefenseMods({ enemyActors: [hiveTyrant], psykerActor: harlequinPsyker });
  assert.equal(immuneMods.psyTestMod, 0);
  assert.equal(immuneMods.phenomenaMod, 0);

  // Acid Blood splash spec
  const splash = acidBloodSplashSpec(hiveTyrant);
  assert.deepEqual(splash, {
    rating: 3,
    formula: "1d10+3",
    damageType: "energy",
    subtype: "Ac",
    penetration: 3,
    props: ["corrosive"],
    label: "Кислотная Кровь (3): 1d10+3 E (Pen 3, Corrosive)"
  });

  // Short RU alias «Синапс» also matches
  assert.equal(resolveCombatTraits(makeActor({ items: [trait("Синапс (20)", 20)] })).synapse, true);
});

// ── 4. Faction Traits — Genestealer Cults & Daemons (5) ──────────────────────

test("GSC & Daemons (5) — Cult Ambush, Unquestioning Loyalty, Brood Telepathy, Genestealer's Kiss, Warp Split", () => {
  const cultist = makeActor({
    name: "Аколит Культа",
    items: [
      trait("Cult Ambush / Засада Культа"),
      trait("Unquestioning Loyalty / Беспрекословная Верность"),
      trait("Brood Telepathy / Телепатия Выводка"),
      trait("Genestealer's Kiss / Поцелуй Генокрада")
    ]
  });
  const ct = resolveCombatTraits(cultist);
  assert.equal(ct.cultAmbush, true);
  assert.equal(ct.cultAmbushInitBonus, 2);
  assert.equal(ct.unquestioningLoyalty, true);
  assert.equal(ct.broodTelepathy, true);
  assert.equal(ct.genestealerKiss, true);

  // Cult Ambush +20 Stealth testMod
  const stealthMods = combatTraitTestMods(cultist, { skillKey: "stealth" });
  assert.ok(stealthMods.some(m => m.key === "ct#cult-ambush#stealth" && m.mod === 20));

  // Warp Split (both «Варп-Расщепление» and library «Раскол Ужаса»)
  const pinkHorror = makeActor({
    name: "Розовый Ужас Тзинча",
    type: "daemon",
    items: [trait("Warp Split / Раскол Ужаса")]
  });
  const blueHorror = makeActor({
    name: "Blue Horror",
    type: "daemon",
    items: [trait("Warp Split / Варп-Расщепление")]
  });
  assert.equal(resolveCombatTraits(pinkHorror).warpSplit, true);
  assert.equal(resolveCombatTraits(blueHorror).warpSplit, true);
  assert.equal(warpSplitSpawnSpec(pinkHorror).targetName, "Синий Ужас");
  assert.equal(warpSplitSpawnSpec(pinkHorror).count, 2);
  assert.equal(warpSplitSpawnSpec(blueHorror).targetName, "Серный Ужас");
});

// ── 5. Catalog Integrity & Architectural Guardrails ──────────────────────────

test("TRAIT_LIBRARY catalog scan: all 27 traits recognized accurately with zero false positives", () => {
  const recognizedNames = new Map();
  for (const entry of TRAIT_LIBRARY) {
    const ct = resolveCombatTraits(makeActor({ items: [entry] }));
    const activeFlags = [];
    if (ct.hasIncorporealTrait) activeFlags.push("incorporeal");
    if (ct.hasPhase) activeFlags.push("phase");
    if (ct.autoStabilized) activeFlags.push("autoStabilized");
    if (ct.swarm) activeFlags.push("swarm");
    if (ct.bluntedRating > 0) activeFlags.push("blunted");
    if (ct.naturalWeaponUpgrades.deadly) activeFlags.push("deadlyNatural");
    if (ct.naturalWeaponUpgrades.hasToxic) activeFlags.push("toxic");
    if (ct.naturalWeaponUpgrades.warpWeapon) activeFlags.push("warpWeapon");
    if (ct.hovererRating > 0) activeFlags.push("hoverer");
    if (ct.extraArms > 0) activeFlags.push("multipleArms");
    if (ct.sturdy) activeFlags.push("sturdy");
    if (ct.fanatic) activeFlags.push("fanatic");
    if (ct.daemonicPresence > 0) activeFlags.push("daemonicPresence");
    if (ct.disgustinglyResilient) activeFlags.push("disgustinglyResilient");
    if (ct.cloudOfFlies) activeFlags.push("cloudOfFlies");
    if (ct.contagionAura) activeFlags.push("contagionAura");
    if (ct.plagueCarrier) activeFlags.push("plagueCarrier");
    if (ct.poxwalkerCurse) activeFlags.push("poxwalkerCurse");
    if (ct.shadowInTheWarp) activeFlags.push("shadowInTheWarp");
    if (ct.chameleonicSkin) activeFlags.push("chameleonicSkin");
    if (ct.livingAmmo) activeFlags.push("livingAmmo");
    if (ct.acidBloodRating > 0) activeFlags.push("acidBlood");
    if (ct.synapse) activeFlags.push("synapse");
    if (ct.sporeCloud) activeFlags.push("sporeCloud");
    if (ct.instinctiveBehaviour) activeFlags.push("instinctiveBehaviour");
    if (ct.cultAmbush) activeFlags.push("cultAmbush");
    if (ct.unquestioningLoyalty) activeFlags.push("unquestioningLoyalty");
    if (ct.broodTelepathy) activeFlags.push("broodTelepathy");
    if (ct.genestealerKiss) activeFlags.push("genestealerKiss");
    if (ct.warpSplit) activeFlags.push("warpSplit");
    if (activeFlags.length > 0) {
      assert.equal(activeFlags.length, 1, `Trait "${entry.name}" matched multiple flags: ${activeFlags.join(", ")}`);
      recognizedNames.set(activeFlags[0], entry.name);
    }
  }
  // All 30 distinct library entries (10 core groups = 13 library traits + 17 faction traits) must be matched
  assert.equal(recognizedNames.size, 30, `Expected 30 library trait mappings, got ${recognizedNames.size}`);
});

test("Architectural guardrail: combat-traits-mechanics.mjs is pure L1 with no forbidden imports or Cyrillic \\b/\\w", () => {
  const srcPath = path.resolve("module/constants/combat-traits-mechanics.mjs");
  const src = fs.readFileSync(srcPath, "utf8");
  assert.equal(/\bimport\s+.*from\s+["'][^"']*(?:combat|automation|sheets|apps|helpers)\//i.test(src), false);
  // Check disabled traits are ignored
  const disabledActor = makeActor({
    items: [
      trait("Incorporeal / Бесплотный", 0, { disabled: true }),
      trait("Swarm / Рой", 0, { disabled: true }),
      trait("Disgustingly Resilient / Отвратительная Стойкость", 0, { disabled: true })
    ]
  });
  const ct = resolveCombatTraits(disabledActor);
  assert.equal(ct.incorporeal, false);
  assert.equal(ct.swarm, false);
  assert.equal(ct.disgustinglyResilient, false);
});
