// tests/mega-audit-fixes-1.test.mjs
// Регрессионные тесты Mega-Audit Fix Engineer 1:
//  • Foundry v14 TypeDataModel Item schemas (combat, void-vehicle, equipment, abilities)
//  • Drug intoxication non-compounding scaling, duration units, vehicle/ship poison guard, ignoresResistanceTalents
//  • Condition `frenzied`, manual armor corrosive degradation, psyForceField metadata, post-Stage-4 combatTraits,
//    aspect-path elite fields, `master` skill rank key
//  • Conditional faith prayers, Evil Eye (Master) duplicate mod removal, talentAttackContext opt-in archetype hitMods,
//    talentRollFx Wave 3 fields, piercing head allActionsPenalty

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { ITEM_MODELS } from "../module/data/models.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { applyCombatChanges } from "../module/automation/core/derived/ae/appliers-combat.mjs";
import { getEffectModes } from "../module/automation/core/derived/ae/modes-collect.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { DRUKHARI_CHEMISTRY } from "../module/constants/drukhari-bio.mjs";
import {
  extractDurationFormula,
  checkPoisonVectorBlocked,
  resolveDrugToxicity,
  resolvePoisonProfile
} from "../module/constants/poison-alchemy-rules.mjs";
import {
  triggerDrugAfterEffect,
  buildDeactivateDrugPatch,
  applyPoisonToActor
} from "../module/helpers/drug-runtime.mjs";
import { resolveMutationEffects } from "../module/constants/mutation-effects.mjs";
import { archetypeAttackMods } from "../module/constants/archetype-passives.mjs";
import { matchesAspectPath } from "../module/constants/aspect-path.mjs";
import { aeldariPathTestMods } from "../module/constants/warrior-aspects-mechanics.mjs";
import { resolveLogisDataState } from "../module/constants/tech-curated-overrides.mjs";
import {
  getFaithPrayerSpec,
  buildPrayerActiveEffectData,
  FAITH_NS
} from "../module/constants/faith-mechanics.mjs";
import { findNavigatorPowerSpec, evaluateNavigatorPowerEffect } from "../module/helpers/navigator.mjs";
import {
  talentTestMods,
  talentAttackContext,
  talentRollFx
} from "../module/constants/talent-mechanics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function setByPath(obj, dotPath, value) {
  const parts = String(dotPath).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (!cur[k] || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  }
  cur[parts[parts.length - 1]] = value;
}

function makeItem(raw, id = "it-1") {
  const it = {
    id,
    _id: id,
    name: raw.name || "Item",
    type: raw.type || "drug",
    flags: structuredClone(raw.flags || {}),
    system: structuredClone(raw.system || {}),
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) setByPath(this, k, v);
      return this;
    }
  };
  return it;
}

function makeCharActor(overrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    sys.characteristics[k].base = 40;
    sys.characteristics[k].total = 40;
    sys.characteristics[k].bonus = 4;
  }
  if (overrides.system) {
    for (const [k, v] of Object.entries(overrides.system)) {
      if (v && typeof v === "object" && !Array.isArray(v) && sys[k] && typeof sys[k] === "object" && !Array.isArray(sys[k])) {
        Object.assign(sys[k], structuredClone(v));
      } else {
        sys[k] = structuredClone(v);
      }
    }
  }
  const items = (overrides.items || []).map((it, idx) => (typeof it.update === "function" ? it : makeItem(it, it.id || `it-${idx + 1}`)));
  items.contents = items;
  items.get = (id) => items.find(i => i.id === id || i._id === id);
  const flags = structuredClone(overrides.flags || {});
  return {
    id: overrides.id || "act-1",
    type: overrides.type || "character",
    name: overrides.name || "Test Character",
    items,
    effects: overrides.effects || [],
    flags,
    system: sys,
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) setByPath(this, k, v);
      return this;
    }
  };
}

// ── 1. Foundry v14 TypeDataModel Item Schemas ────────────────────────────────

test("1. Foundry v14 TypeDataModel schemas preserve combat, void-vehicle, equipment & ability fields", () => {
  // items-combat.mjs: weapon.natural + ammo Wave 6 fields & onHitEffect object
  const wClean = ITEM_MODELS.weapon.cleanData({ natural: true });
  assert.equal(wClean.natural, true);
  assert.equal(ITEM_MODELS.weapon.cleanData({}).natural, false);

  const ammoClean = ITEM_MODELS.ammo.cleanData({
    clipInfinite: true,
    ignoreShield: true,
    ignoreIncorporeal: true,
    ignoreDaemonic: true,
    ignoreCover: true,
    ignoreNaturalArmour: true,
    ignoreOrganicTb: true,
    silenced: true,
    onHitEffect: { kind: "infinite_clip", clipInfinite: true }
  });
  assert.equal(ammoClean.clipInfinite, true);
  assert.equal(ammoClean.ignoreShield, true);
  assert.equal(ammoClean.ignoreIncorporeal, true);
  assert.equal(ammoClean.ignoreDaemonic, true);
  assert.equal(ammoClean.ignoreCover, true);
  assert.equal(ammoClean.ignoreNaturalArmour, true);
  assert.equal(ammoClean.ignoreOrganicTb, true);
  assert.equal(ammoClean.silenced, true);
  assert.deepEqual(ammoClean.onHitEffect, { kind: "infinite_clip", clipInfinite: true });

  // items-void-vehicle.mjs: all 23 Wave 7A flags on vehicleTrait + waveSerpentShield on vehicleGear
  const wave7Flags = [
    "advancedControls", "advancedTargeting", "amphibious", "assaultRamp", "enclosed",
    "fallBreaks", "indestructibleChassis", "landResupply", "legion", "multiLegged",
    "multipleArms", "multiTargeter", "onslaught", "orbitalDeployment", "sealed",
    "sideHatches", "superHeavy", "vectorThrusters", "voidcraft", "vtol",
    "craftOfHeavens", "warOfHeavens", "waveSerpentShield"
  ];
  for (const flag of wave7Flags) {
    assert.ok(Object.hasOwn(SYSTEM_DEFAULTS.Item.vehicleTrait.effects, flag), `Missing vehicleTrait.effects.${flag}`);
  }
  const vtCleanBool = ITEM_MODELS.vehicleTrait.cleanData({ effects: { waveSerpentShield: true, multipleArms: true, advancedControls: true } });
  assert.equal(vtCleanBool.effects.waveSerpentShield, true);
  assert.equal(vtCleanBool.effects.multipleArms, true);
  assert.equal(vtCleanBool.effects.advancedControls, true);
  const vtCleanNum = ITEM_MODELS.vehicleTrait.cleanData({ effects: { multipleArms: 4 } });
  assert.equal(vtCleanNum.effects.multipleArms, 4);
  const vgClean = ITEM_MODELS.vehicleGear.cleanData({ effects: { waveSerpentShield: true } });
  assert.equal(vgClean.effects.waveSerpentShield, true);

  // items-equipment.mjs: implant & cybernetic effects + drug fields
  for (const kind of ["implant", "cybernetic"]) {
    const clean = ITEM_MODELS[kind].cleanData({
      effects: {
        vsType: { energy: 2 },
        vsSub: { Fl: 3 },
        regen: 2,
        testMods: [{ skill: ["awareness"], mod: 10 }],
        reactiveActionKey: "phase_shift",
        passiveSpec: { kind: "auto" },
        actionSpec: { ap: 1 },
        storageSpec: { slots: 2 },
        reactiveSpec: { trigger: "hit" }
      }
    });
    assert.deepEqual(clean.effects.vsType, { energy: 2 });
    assert.deepEqual(clean.effects.vsSub, { Fl: 3 });
    assert.equal(clean.effects.regen, 2);
    assert.equal(clean.effects.testMods.length, 1);
    assert.equal(clean.effects.reactiveActionKey, "phase_shift");
    assert.deepEqual(clean.effects.passiveSpec, { kind: "auto" });
    assert.deepEqual(clean.effects.actionSpec, { ap: 1 });
    assert.deepEqual(clean.effects.storageSpec, { slots: 2 });
    assert.deepEqual(clean.effects.reactiveSpec, { trigger: "hit" });
  }

  const drugClean = ITEM_MODELS.drug.cleanData({
    toxicity: 2,
    instant: false,
    detoxRollThreshold: 9,
    ignoresArmorSealed: true,
    ignoresResistanceTalents: true,
    alchemyTiers: { base: "+10 WS" },
    activeEffect: { isActive: true, isAfterEffect: true, afterEffectMult: 2, baseAfterEffectStatMods: { s: -20 } },
    specialEffects: { painPerTurn: 1, countertox: true },
    afterEffectSpecial: { painCost: 15 }
  });
  assert.equal(drugClean.toxicity, 2);
  assert.equal(drugClean.detoxRollThreshold, 9);
  assert.equal(drugClean.ignoresArmorSealed, true);
  assert.equal(drugClean.ignoresResistanceTalents, true);
  assert.deepEqual(drugClean.alchemyTiers, { base: "+10 WS" });
  assert.equal(drugClean.activeEffect.afterEffectMult, 2);
  assert.deepEqual(drugClean.activeEffect.baseAfterEffectStatMods, { s: -20 });
  assert.equal(drugClean.specialEffects.painPerTurn, 1);
  assert.equal(drugClean.specialEffects.countertox, true);
  assert.equal(drugClean.afterEffectSpecial.painCost, 15);

  // Stimm cleaned through Foundry v14 TypeDataModel still resolves toxicity = 1 (not 0)
  const stimmLib = CHEMISTRY_LIBRARY.find(c => /Stimm \/ Стимм/i.test(c.name));
  const stimmCleaned = { name: stimmLib.name, type: "drug", system: ITEM_MODELS.drug.cleanData(stimmLib.system) };
  assert.equal(resolveDrugToxicity(stimmCleaned, makeCharActor()).baseToxicity, 1);

  // items-abilities.mjs: navigatorPower opposed/opposedSpec/grade/effects + mutation.effects
  const navCleanObj = ITEM_MODELS.navigatorPower.cleanData({
    grade: "master",
    opposed: { char: "wp", skill: "", mod: -10, label: "W−10", safe: false },
    opposedSpec: { char: "wp", skill: "", mod: -10, label: "W−10", safe: false },
    effects: { targetScope: "enemies", grades: { novice: {}, adept: {}, master: {} } }
  });
  assert.equal(navCleanObj.grade, "master");
  assert.deepEqual(navCleanObj.opposed, { char: "wp", skill: "", mod: -10, label: "W−10", safe: false });
  assert.deepEqual(navCleanObj.opposedSpec, { char: "wp", skill: "", mod: -10, label: "W−10", safe: false });
  assert.ok(navCleanObj.effects.grades.master);
  const navCleanFalse = ITEM_MODELS.navigatorPower.cleanData({ opposed: false, opposedSpec: null });
  assert.equal(navCleanFalse.opposed, false);
  assert.equal(navCleanFalse.opposedSpec, null);

  const mutClean = ITEM_MODELS.mutation.cleanData({
    effects: { naturalArmour: 3, machine: 2, regen: 1, testMods: [{ char: ["wp"], mod: 10 }], tags: ["immuneBleeding"] }
  });
  assert.equal(mutClean.effects.naturalArmour, 3);
  assert.equal(mutClean.effects.machine, 2);
  assert.equal(mutClean.effects.regen, 1);
  assert.equal(mutClean.effects.testMods.length, 1);
  assert.deepEqual(mutClean.effects.tags, ["immuneBleeding"]);
});

// ── 2. Non-compounding Drug Intoxication Scaling, Duration Units & Poisons ───

test("2. Non-compounding afterEffectMult scaling in drug-runtime.mjs & context.mjs + legacy restoration", async () => {
  const stimmLib = CHEMISTRY_LIBRARY.find(c => /Stimm \/ Стимм/i.test(c.name));
  const stimm = makeItem({
    name: stimmLib.name,
    type: "drug",
    system: ITEM_MODELS.drug.cleanData(stimmLib.system)
  }, "stimm-nc");

  // High intoxication (excess 5 -> afterEffectMult = 2)
  const actor = makeCharActor({
    system: { race: "drukhari", painActive: true, toxicity: 7 },
    items: [stimm]
  });

  // Trigger after-effect TWICE without deactivating in between — base mods must NEVER compound (-20 -> -40 -> -80)!
  const r1 = await triggerDrugAfterEffect(actor, stimm, { silent: true, notify: false });
  assert.equal(r1.afterEffectMult, 2);
  assert.equal(stimm.system.afterEffectStatMods.s, -20, "Must not mutate base afterEffectStatMods in-place");
  assert.equal(stimm.system.activeEffect.afterEffectMult, 2);
  assert.equal(r1.effectiveAfterStatMods.s, -40);

  const r2 = await triggerDrugAfterEffect(actor, stimm, { silent: true, notify: false });
  assert.equal(r2.afterEffectMult, 2);
  assert.equal(stimm.system.afterEffectStatMods.s, -20, "Still -20 after second trigger (no compounding!)");
  assert.equal(r2.effectiveAfterStatMods.s, -40);

  // Derived pipeline dynamically applies afterEffectStatMods * afterEffectMult (-20 * 2 = -40)
  prepareCharacterData(actor);
  assert.equal(actor.system.drugCharMods.s, -40);
  assert.equal(actor.system.drugCharMods.t, -40);
  assert.equal(actor.system.drugCharMods.ag, -40);

  // Legacy world item with pre-mutated afterEffectStatMods (-40) + baseAfterEffectStatMods (-20)
  const legacyStimm = makeItem({
    name: "Legacy Stimm",
    type: "drug",
    system: {
      ...ITEM_MODELS.drug.cleanData(stimmLib.system),
      afterEffectStatMods: { ws: 0, bs: 0, s: -40, t: -40, ag: -40, int: 0, per: 0, wp: 0, fel: 0 },
      activeEffect: {
        isActive: true,
        isAfterEffect: true,
        afterEffectMult: 2,
        baseAfterEffectStatMods: { s: -20, t: -20, ag: -20 }
      }
    }
  }, "stimm-legacy");
  const legacyActor = makeCharActor({ items: [legacyStimm] });
  prepareCharacterData(legacyActor);
  assert.equal(legacyActor.system.drugCharMods.s, -40, "Legacy baseAfterEffectStatMods must not double-scale to -80");

  await legacyStimm.update(buildDeactivateDrugPatch(legacyStimm));
  assert.equal(legacyStimm.system.afterEffectStatMods.s, -20);
  assert.equal(legacyStimm.system.activeEffect.afterEffectMult, 1);
  assert.deepEqual(legacyStimm.system.activeEffect.baseAfterEffectStatMods, {});
});

test("3. extractDurationFormula handles hours/days/minutes/rounds accurately", () => {
  const byName = (re) => CHEMISTRY_LIBRARY.find(c => re.test(c.name));
  const rose = byName(/Rose \/ Роза/i);
  const stimul = byName(/Stimul \/ Стимул/i);
  const boniokar = byName(/Boniokar/i);
  const greyve = byName(/Greyve \/ Грейв/i);
  const stimm = byName(/Stimm \/ Стимм/i);
  const suinsaim = byName(/Suinsaim/i);
  const serpentin = DRUKHARI_CHEMISTRY.find(c => /Серпентин/i.test(c.name));

  // Hours and days MUST NOT count down in combat rounds!
  assert.equal(extractDurationFormula(rose.system.duration, rose.system.effect), "");
  assert.equal(extractDurationFormula(stimul.system.duration, stimul.system.effect), "");
  assert.equal(extractDurationFormula(boniokar.system.duration, boniokar.system.effect), "");
  assert.equal(extractDurationFormula(greyve.system.duration, greyve.system.effect), "");
  assert.equal(extractDurationFormula("4 hours"), "");
  assert.equal(extractDurationFormula("2 дня"), "");

  // Explicit numeric minutes convert N * 12 rounds
  assert.equal(extractDurationFormula(serpentin.system.duration, serpentin.system.effect), "120");
  assert.equal(extractDurationFormula("5 min"), "60");
  assert.equal(extractDurationFormula("1d5 минут"), "");

  // Combat rounds remain intact
  assert.equal(extractDurationFormula(stimm.system.duration, stimm.system.effect), "3d10");
  assert.equal(extractDurationFormula(suinsaim.system.duration, suinsaim.system.effect), "5");
});

test("4. Poison vehicle/ship rejection & ignoresResistanceTalents bypass", async () => {
  const warnings = [];
  const prevUi = globalThis.ui;
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m), info: () => {} } };
  try {
    const deadly = makeItem(CHEMISTRY_LIBRARY.find(c => /Deadly Venom/i.test(c.name)), "dv-1");
    const metallotoxin = makeItem(DRUKHARI_CHEMISTRY.find(c => /Металлотоксин/i.test(c.name)), "mt-1");
    const tank = { id: "v1", type: "vehicle", name: "Леман Русс", system: { characteristics: { t: { total: 40 } } }, items: [] };
    const ship = { id: "s1", type: "ship", name: "Крейсер", system: { characteristics: { t: { total: 40 } } }, items: [] };

    const rVeh = await applyPoisonToActor(tank, deadly, { silent: false });
    assert.equal(rVeh.ok, false);
    assert.equal(rVeh.reason, "non-living-vehicle");
    assert.equal(warnings.length, 1);

    const rShip = await applyPoisonToActor(ship, deadly, { silent: false });
    assert.equal(rShip.ok, false);
    assert.equal(rShip.reason, "non-living-vehicle");
    assert.equal(warnings.length, 2);

    // Metallotoxin is anti-vehicle corrosive gas -> NOT rejected as non-living-vehicle!
    const rMeta = await applyPoisonToActor(tank, metallotoxin, { silent: true, rollFn: () => 5 });
    assert.notEqual(rMeta.reason, "non-living-vehicle");
  } finally {
    if (prevUi === undefined) delete globalThis.ui; else globalThis.ui = prevUi;
  }

  // ignoresResistanceTalents bypasses Glade & living abs.immunePoison, but NOT Daemon or Pure Machine
  const gladeActor = makeCharActor({
    items: [{
      id: "g1", type: "drug", name: "Glade / Роща",
      system: { activeEffect: { isActive: true, isAfterEffect: false }, specialEffects: { immuneToPoisons: true } }
    }]
  });
  assert.equal(checkPoisonVectorBlocked(gladeActor, ["wound"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(gladeActor, ["wound"], { ignoresResistanceTalents: true }).blocked, false);

  const livingImmune = makeCharActor({ system: { absorption: { immunePoison: true } } });
  assert.equal(checkPoisonVectorBlocked(livingImmune, ["wound"]).blocked, true);
  assert.equal(checkPoisonVectorBlocked(livingImmune, ["wound"], { ignoresResistanceTalents: true }).blocked, false);

  const daemonImmune = makeCharActor({ type: "daemon", system: { absorption: { immunePoison: true } } });
  assert.equal(checkPoisonVectorBlocked(daemonImmune, ["wound"], { ignoresResistanceTalents: true }).blocked, true);

  const necronImmune = makeCharActor({ system: { race: "necron", absorption: { immunePoison: true } } });
  assert.equal(checkPoisonVectorBlocked(necronImmune, ["wound"], { ignoresResistanceTalents: true }).blocked, true);

  // resolvePoisonProfile falls back to POISON_SPECS even after Foundry v14 TypeDataModel fills false/0 defaults
  const knightsbaneLib = CHEMISTRY_LIBRARY.find(c => /Knightsbane/i.test(c.name));
  const kbCleaned = { name: knightsbaneLib.name, type: "drug", system: ITEM_MODELS.drug.cleanData(knightsbaneLib.system) };
  assert.equal(resolvePoisonProfile(kbCleaned).ignoresResistanceTalents, true);
  const tp3Lib = CHEMISTRY_LIBRARY.find(c => /TP-III/i.test(c.name));
  const tp3Cleaned = { name: tp3Lib.name, type: "drug", system: ITEM_MODELS.drug.cleanData(tp3Lib.system) };
  assert.equal(resolvePoisonProfile(tp3Cleaned).ignoresArmorSealed, true);
});

// ── 3. conditions.frenzied, Manual Armor Corrosion, psyForceField, combatTraits, aspect-path, master ──

test("5. conditions.frenzied works across mutation-effects, archetype-passives, modifiers & armor-absorption", () => {
  // mutation-effects: Горящая Голова
  const actorMut = makeCharActor({ system: { conditions: { frenzied: true, frenzy: false } } });
  const burnHead = resolveMutationEffects({ name: "Горящая Голова", type: "mutation", system: {} }, actorMut);
  assert.equal(burnHead.fearRating, 2);

  // archetype-passives: Орден Кровавой Розы
  const sister = makeCharActor({ system: { loyalAffil: "order:Кровавой Розы", conditions: { frenzied: true, frenzy: false } } });
  assert.equal(archetypeAttackMods(sister, { isMelee: true, rofMode: "charge" }).dmg, 1);

  // modifiers + armor-absorption: Сбруя Ярости + Khorne
  const khorneActor = makeCharActor({
    system: {
      alignment: "renegade",
      patron: "khorne",
      conditions: { frenzied: true, frenzy: false }
    },
    items: [
      { id: "arm1", type: "armor", name: "Силовая Броня", system: { ...structuredClone(SYSTEM_DEFAULTS.Item.armor), equipped: true, body: 8 } },
      { id: "am1", type: "armorMod", name: "Сбруя Ярости", system: { ...structuredClone(SYSTEM_DEFAULTS.Item.armorMod), installedOn: "arm1", effects: { ...structuredClone(SYSTEM_DEFAULTS.Item.armorMod.effects), chaosMod: "fury" } } }
    ]
  });
  prepareCharacterData(khorneActor);
  assert.equal(khorneActor.system.absorption.chaosFuryActive, true);
  assert.equal(khorneActor.system.absorption.frenzyCritReduce, 20);
  assert.ok(khorneActor.system.implantRegen >= 4);
});

test("6. Manual armor subtracts actor corrosiveDegraded, psyForceField propagates metadata & combatTraits refreshes post-Stage-4", () => {
  // Manual armor corrosive degradation
  const corrodedActor = makeCharActor({
    system: { armor: { head: 4, body: 8, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 } },
    flags: { "warhammer-dbc": { corrosiveDegraded: { body: 3, head: 6 } } }
  });
  prepareCharacterData(corrodedActor);
  assert.equal(corrodedActor.system.absorption.armorOnly.body, 5, "8 - 3 corroded = 5 AP");
  assert.equal(corrodedActor.system.absorption.armorOnly.head, 0, "4 - 6 corroded clamped to 0 AP");
  assert.equal(corrodedActor.system.absorption.noShield.body, 5);

  // psyForceField metadata propagation in psyker-pass2.mjs
  const psyItem = makeItem({
    name: "Психосиловой Барьер",
    type: "psychicPower",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.psychicPower),
      isSustained: true,
      manifestedEPR: 4,
      effects: {
        ...structuredClone(SYSTEM_DEFAULTS.Item.psychicPower.effects),
        targetScope: "self",
        forceFieldFormula: "40",
        shieldNature: "warp",
        shieldType: "deflector",
        overloadThreshold: 5
      }
    }
  }, "psy-ff-1");
  const psyActor = makeCharActor({
    system: { isPsyker: true, psyker: { rating: 4, class: "bound", sustain: 0, currentRating: 4 } },
    items: [psyItem]
  });
  prepareCharacterData(psyActor);
  assert.equal(psyActor.system.psyForceField.rating, 40);
  assert.equal(psyActor.system.psyForceField.shieldType, "deflector");
  assert.equal(psyActor.system.psyForceField.overloadThreshold, 5);
  assert.equal(psyActor.system.psyForceField.sourceId, "psy-ff-1");
  assert.equal(psyActor.system.psyForceField.nature, "warp");

  // appliers-combat.mjs propagates shieldType / overloadThreshold / sourceId from AE psyEffect
  const modes = getEffectModes();
  const aeActor = makeCharActor({
    effects: [{
      id: "ef-ff",
      name: "Щит Варпа",
      disabled: false,
      flags: { "warhammer-dbc": { psyEffect: { powerName: "Щит Варпа", powerId: "p-99", shieldType: "penetrating", overloadThreshold: 3, forceFieldNature: "warp" } } }
    }]
  });
  const emptyBuckets = {
    initChanges: [], speedChanges: [], ablativeChanges: [], flyerChanges: [],
    woundsMaxChanges: [], fearChanges: [], sizeChanges: [], reactionChanges: [], prChanges: [],
    forceFieldChanges: [{ key: "wda.forceField", mode: modes.UPGRADE, value: 45, isTechFF: false, ffLabel: "Щит Варпа" }]
  };
  applyCombatChanges(aeActor, aeActor.system, emptyBuckets, modes, {});
  assert.equal(aeActor.system.psyForceField.rating, 45);
  assert.equal(aeActor.system.psyForceField.shieldType, "penetrating");
  assert.equal(aeActor.system.psyForceField.overloadThreshold, 3);
  assert.equal(aeActor.system.psyForceField.sourceId, "p-99");

  // Post-Stage-4 system.combatTraits updated in encumbrance-movement.mjs
  const hoverActor = makeCharActor({
    items: [
      { id: "tr-hov", type: "trait", name: "Hoverer (A.b)", system: {} },
      { id: "tr-ag", type: "trait", name: "Unnatural Agility", system: { effects: { charBonusStat: "ag", charBonusValue: 3 } } }
    ]
  });
  prepareCharacterData(hoverActor);
  assert.equal(hoverActor.system.hovererRating, 7);
  assert.equal(hoverActor.system.combatTraits.hovererRating, 7, "system.combatTraits must be updated post-Stage-4");
});

test("7. aspect-path reads eliteArchetype/eliteArchetypes/chosenElites/paths & master rank key works in warrior-aspects & tech-curated", () => {
  assert.equal(matchesAspectPath({ system: { eliteArchetype: "Воющие Баньши" } }, "Воющие Баньши"), true);
  assert.equal(matchesAspectPath({ system: { eliteArchetype: { name: "Жалящие Скорпионы" } } }, "Жалящие Скорпионы"), true);
  assert.equal(matchesAspectPath({ system: { eliteArchetypes: [{ name: "Варп-Пауки" }] } }, "Варп-Пауки"), true);
  assert.equal(matchesAspectPath({ system: { chosenElites: ["Огненные Драконы"] } }, "Огненные Драконы"), true);
  assert.equal(matchesAspectPath({ system: { paths: [{ key: "farseer", name: "Провидец" }] } }, "Видящие"), true);

  // warrior-aspects-mechanics: master === mastery (+40)
  const bansheeMaster = makeCharActor({
    system: {
      paths: [{ key: "banshee", grade: "master" }],
      skills: { acrobatics: { rank: "master" } }
    }
  });
  const bansheeMastery = makeCharActor({
    system: {
      paths: [{ key: "banshee", grade: "master" }],
      skills: { acrobatics: { rank: "mastery" } }
    }
  });
  assert.deepEqual(
    aeldariPathTestMods(bansheeMaster, { skillKey: "acrobatics" }),
    aeldariPathTestMods(bansheeMastery, { skillKey: "acrobatics" })
  );

  // tech-curated-overrides: Logic rank "master" -> max 5 Logis-Data (identical to "mastery")
  const techMaster = makeCharActor({
    system: { skills: { logic: { rank: "master" } } },
    flags: { "warhammer-dbc": { logisData: { cur: 2 } } }
  });
  assert.equal(resolveLogisDataState(techMaster).max, 5);
});

// ── 4. Faith Conditional Prayers, Navigator Evil Eye, Talent Context & RollFx ──

test("8. Conditional faith prayers emit conditional: true & Navigator Evil Eye (Master) removes duplicate WP testMods", () => {
  const conditionalPrayers = [
    "Гимн Крестового Похода",
    "Наставление Воина",
    "Литания Ненависти",
    "Молитва Мученика",
    "Катехизис Изгнания"
  ];
  for (const name of conditionalPrayers) {
    const spec = getFaithPrayerSpec(name);
    assert.ok(spec, `Prayer spec found: ${name}`);
    assert.ok(spec.testModDefs.every(d => d.conditional === true), `${name} testModDefs must have conditional: true`);
    const ae = buildPrayerActiveEffectData({ id: spec.key, name }, { rounds: 2 });
    const tms = ae.flags[FAITH_NS].psyEffect.testMods;
    assert.ok(tms.length > 0 && tms.every(tm => tm.conditional === true), `${name} AE testMods must forward conditional: true`);
  }

  // Unconditional prayer (Слово Пастыря) remains non-conditional
  const wordAe = buildPrayerActiveEffectData({ id: "wos", name: "Слово Пастыря" }, { rounds: 2 });
  assert.equal(Boolean(wordAe.flags[FAITH_NS].psyEffect.testMods[0].conditional), false);

  // Navigator Evil Eye (Master) keeps wda.char.wp.mod (-10) with no duplicate testMods
  const evilEye = findNavigatorPowerSpec("Evil Eye");
  assert.ok(evilEye);
  const evMaster = evaluateNavigatorPowerEffect(evilEye, { grade: "master" });
  assert.ok(evMaster.changes.some(c => c.key === "wda.char.wp.mod" && c.value === "-10"));
  assert.deepEqual(evMaster.effects.testMods, []);
});

test("9. talentAttackContext emits opt-in conditional archetype/legion hitMods, talentRollFx copies Wave 3 flags, piercing head penalty wired", () => {
  const sword = { name: "Цепной Меч", system: { weaponClass: "melee", weaponType: "chain" } };
  const rifle = { name: "Лазган", system: { weaponClass: "basic", weaponType: "laser" } };

  // Assassin -> opt-in +10 (auto: false)
  const assassin = makeCharActor({ system: { archetype: "Ассасин" } });
  const aCtx = talentAttackContext(assassin, rifle, { isMelee: false });
  assert.ok(aCtx.hit.some(h => h.mod === 10 && h.auto === false), "Assassin opt-in +10");

  // Night Raptor -> opt-in +30 on Charge (rof: ["charge"], auto: false)
  const nr = makeCharActor({ system: { archetype: "Ночной Раптор" } });
  const nrCtx = talentAttackContext(nr, sword, { isMelee: true });
  assert.ok(nrCtx.hit.some(h => h.mod === 30 && h.auto === false && h.rof?.includes("charge")), "Night Raptor opt-in +30 Charge");

  // Night Hunter & Tallarn -> opt-in +10 (auto: false)
  const nh = makeCharActor({ system: { archetype: "Ночной Охотник" } });
  assert.ok(talentAttackContext(nh, sword, { isMelee: true }).hit.some(h => h.mod === 10 && h.auto === false));
  const tallarn = makeCharActor({ system: { loyalAffil: "regiment:Талларн" } });
  assert.ok(talentAttackContext(tallarn, rifle, { isMelee: false }).hit.some(h => h.mod === 10 && h.auto === false));

  // Assault Marine -> opt-in +10 on Charge (rof: ["charge"], auto: false)
  const assault = makeCharActor({ system: { archetype: "Штурмовой Десантник" } });
  assert.ok(talentAttackContext(assault, sword, { isMelee: true }).hit.some(h => h.mod === 10 && h.auto === false && h.rof?.includes("charge")));

  // Chaplain & Company Champion -> opt-in +10 in melee (auto: false)
  const chaplain = makeCharActor({ system: { archetype: "Капеллан" } });
  assert.ok(talentAttackContext(chaplain, sword, { isMelee: true }).hit.some(h => h.mod === 10 && h.auto === false));
  const champ = makeCharActor({ system: { archetype: "Чемпион Ордена" } });
  assert.ok(talentAttackContext(champ, sword, { isMelee: true }).hit.some(h => h.mod === 10 && h.auto === false));

  // Tactical Marine (Devastator Doctrine, non-heavy rifle) -> opt-in +10 at long range
  const tacDev = makeCharActor({ system: { archetype: "Тактический Десантник" }, flags: { "warhammer-dbc": { codexDoctrine: "devastator" } } });
  assert.ok(talentAttackContext(tacDev, rifle, { isMelee: false }).hit.some(h => h.mod === 10 && h.auto === false));

  // Raven Guard (XIX Sable Brand active) -> opt-in +10 on Charge
  const rg = makeCharActor({
    system: { race: "astartes", geneSeed: { legion: "XIX", chapter: "" } },
    flags: { "warhammer-dbc": { legionCurseActive: true } }
  });
  assert.ok(talentAttackContext(rg, sword, { isMelee: true }).hit.some(h => h.mod === 10 && h.auto === false && h.rof?.includes("charge")));

  // talentRollFx copies doubleTap, cageFiring, evadeCostMult, extraHits, purgeTheWitch
  const w3Actor = makeCharActor({
    items: [
      { id: "t1", type: "talent", name: "Double Tap / Двойной Выстрел", system: {} },
      { id: "t2", type: "talent", name: "Cage Firing / Огневая Клеть", system: {} },
      { id: "t3", type: "talent", name: "Lasgun Volley / Лазерный Залп", system: {} },
      { id: "t4", type: "talent", name: "Purge the Witch / Очистить Ведьму", system: {} }
    ]
  });
  const flamer = { name: "Огнемёт", system: { weaponClass: "basic", weaponType: "flame" } };
  const fx1 = talentRollFx({
    actor: w3Actor,
    weapon: rifle,
    isMelee: false,
    rofMode: "semi",
    props: [],
    toggles: ["Double Tap", "Cage Firing", "Lasgun Volley"]
  });
  assert.equal(fx1.doubleTap, true);
  assert.equal(fx1.cageFiring, true);
  assert.equal(fx1.evadeCostMult, 2);
  assert.equal(fx1.extraHits, 1);

  const fx2 = talentRollFx({
    actor: w3Actor,
    weapon: flamer,
    isMelee: false,
    rofMode: "single",
    props: [],
    toggles: []
  });
  assert.equal(fx2.purgeTheWitch, true);

  // Piercing head penalty (-10) wired into talentTestMods & talentAttackContext
  const impaledActor = makeCharActor({
    system: { piercingPenalties: { active: true, locations: ["head"], allActionsPenalty: -10, spdPenalty: 0 } }
  });
  assert.ok(talentTestMods(impaledActor, { skillKey: "awareness" }).some(m => m.key === "cond#piercing-head" && m.mod === -10 && m.auto === true));
  assert.ok(talentAttackContext(impaledActor, rifle, { isMelee: false }).hit.some(h => h.key === "cond#piercing-head" && h.mod === -10 && h.auto === true));
});

test("10. File line caps, L1 boundaries & zero Cyrillic \\b/\\w regexes in all modified files", () => {
  const modLines = fs.readFileSync(path.join(ROOT, "module/data/derived/character/modifiers.mjs"), "utf8").split(/\r?\n/).length;
  assert.ok(modLines <= 995, `modifiers.mjs must be <= 995 lines (got ${modLines})`);

  const nonConstFiles = [
    "module/data/defaults/items-combat.mjs",
    "module/data/defaults/items-void-vehicle.mjs",
    "module/data/defaults/items-equipment.mjs",
    "module/data/defaults/items-abilities.mjs",
    "module/data/derived/character/context.mjs",
    "module/helpers/drug-runtime.mjs",
    "module/data/derived/character/modifiers.mjs",
    "module/data/derived/character/armor-absorption.mjs",
    "module/data/derived/character/psyker-pass2.mjs",
    "module/automation/core/derived/ae/appliers-combat.mjs",
    "module/data/derived/character/encumbrance-movement.mjs"
  ];
  for (const rel of nonConstFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 1000, `${rel} exceeds 1000 lines (${lines})`);
    assert.ok(!/[а-яёА-ЯЁ]\\[bw]|\\[bw][а-яёА-ЯЁ]/.test(src), `Cyrillic \\b/\\w in ${rel}`);
  }

  const l1Files = [
    "module/constants/poison-alchemy-rules.mjs",
    "module/constants/mutation-effects.mjs",
    "module/constants/archetype-passives.mjs",
    "module/constants/aspect-path.mjs",
    "module/constants/warrior-aspects-mechanics.mjs",
    "module/constants/tech-curated-overrides.mjs",
    "module/constants/faith-mechanics.mjs",
    "module/constants/navigator-powers.mjs"
  ];
  for (const rel of l1Files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!/from\s+["']\.\.\//.test(src), `L1 constants file ${rel} must import only ./ within constants/`);
    assert.ok(!/[а-яёА-ЯЁ]\\[bw]|\\[bw][а-яёА-ЯЁ]/.test(src), `Cyrillic \\b/\\w in ${rel}`);
  }
});
