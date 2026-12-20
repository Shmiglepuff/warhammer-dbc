import test from "node:test";
import assert from "node:assert/strict";

import {
  truebornBonusGp, truebornUpgradeSlots, TRUEBORN_UPGRADE_SLOTS,
  WRACK_UPGRADE_GP_COST, WRACK_TRAIT_UPGRADES, SEER_RECORD_TIERS
} from "../module/apps/chargen/constants.mjs";
import {
  ORIGIN_SCOPED_GP_POOLS, ORIGIN_MECHANICS, computeAeldariOriginBundle
} from "../module/constants/aeldari-chargen.mjs";
import { RACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { qualityEffects } from "../module/constants/quality.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { initiativePlan } from "../module/combat/initiative.mjs";
import {
  creationGearRequest, effectiveGearRarity, creationGearDocAllowed, isDrukhariAllowedEldarItem
} from "../module/sheets/character/creation/gear-rules.mjs";
import { prepareCreationContext, applyCreationActorState } from "../module/sheets/character/creation/apply-actor-state.mjs";
import { applyCreationOrigins } from "../module/sheets/character/creation/apply-origins.mjs";
import { checkEldarNonSeerOverload } from "../module/sheets/character/psy-rules.mjs";
import { racialAffinityShift, applyRacialAffinity } from "../module/constants/advancement.mjs";
import { eliteRaceMatch, calcEliteXpCost } from "../module/helpers/elites.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { AELDARI_ELITES } from "../module/constants/elite-archetypes-aeldari.mjs";

function makeMockSheet(actorData = {}) {
  const actor = {
    type: "character",
    name: "Test Aeldari",
    items: [],
    flags: {},
    _source: { system: { experience: { spentOther: 0 }, fate: { max: 0 }, wounds: { max: 0 }, psyker: { rating: 0 } } },
    system: {
      race: "",
      subrace: "",
      alignment: "",
      archetype: "",
      characteristics: {
        ws: { base: 0 }, bs: { base: 0 }, s: { base: 0 }, t: { base: 0 },
        ag: { base: 0 }, int: { base: 0 }, per: { base: 0 }, wp: { base: 0 },
        fel: { base: 0 }, inf: { base: 0 }
      },
      wounds: { value: 0, max: 0, critical: 0 },
      fate: { value: 0, max: 0, base: 0 },
      corruption: { value: 0, threshold: 0 },
      insanity: { value: 0, threshold: 0 },
      experience: { total: 5000, spentOther: 0 },
      psyker: { rating: 0, class: "" },
      skills: {},
      groupSkills: {},
      ...actorData
    },
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { (this.flags[ns] ||= {})[k] = v; },
    async update(diff) {
      for (const [path, val] of Object.entries(diff)) {
        const parts = path.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur = cur[parts[i]] ||= {};
        }
        cur[parts.at(-1)] = val;
        if (path.startsWith("flags.")) {
          const [, ns, k] = parts;
          (this.flags[ns] ||= {})[k] = val;
        }
      }
    },
    async createEmbeddedDocuments(_type, docs) {
      const created = docs.map((d, i) => ({
        ...structuredClone(d),
        id: `item_${this.items.length + i + 1}`,
        getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
      }));
      this.items.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(_type, ids) {
      const kill = new Set(ids);
      this.items = this.items.filter(i => !kill.has(i.id));
    }
  };
  return {
    actor,
    _resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast }) {
      const race = RACES[raceKey] || null;
      const pastKey = raceKey === "ynnari" ? ynnariPast : raceKey === "harlequin" ? harlequinPast : "";
      const past = pastKey ? RACES[pastKey] : null;
      const sub = subraceKey ? SUBRACE_DATA[subraceKey] : null;
      const arch = archKey ? ARCHETYPES[archKey] : null;
      return { race, past, pastKey, sub, arch };
    },
    _creationCharSum({ race, past, arch, sub }) {
      const base = (past?.chars || race?.chars || {});
      const out = {};
      for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]) {
        out[k] = (base[k] || 30) + (arch?.charBonus?.[k] || 0) + (sub?.charMods?.[k] || 0);
      }
      return out;
    },
    async _rollWoundsFormula(f) {
      const m = String(f || "").match(/(\d+)\s*\+\s*1d(\d+)/);
      return m ? Number(m[1]) + 3 : (Number(f) || 10);
    },
    async _createTraitsFromList(list, src) {
      const docs = (list || []).filter(t => t?.name).map(t => ({
        name: t.name, type: "trait", system: { benefit: t.benefit || "", source: src, rating: t.rating || 0, hasRating: !!t.hasRating, effects: t.effects || {} }
      }));
      if (docs.length) await actor.createEmbeddedDocuments("Item", docs);
      return docs.length;
    },
    _applyThemeClasses() {}
  };
}

test("Audit Stage 1 & 2: Trueborn 0 extra GP + 6 upgrade slots, Scoped GP pools, and Origin mechanics", () => {
  assert.equal(truebornBonusGp("truebornDrukhari"), 0);
  assert.equal(truebornUpgradeSlots("truebornDrukhari"), TRUEBORN_UPGRADE_SLOTS);
  assert.equal(TRUEBORN_UPGRADE_SLOTS, 6);
  assert.equal(SUBRACE_DATA.truebornDrukhari.gpBonus, 3);
  assert.equal(WRACK_UPGRADE_GP_COST, 3);
  assert.equal(WRACK_TRAIT_UPGRADES.length, 7);
  assert.equal(SEER_RECORD_TIERS.length, 4);

  // Scoped GP pools MUST NOT leak into general gpBonus
  const kaelor = computeAeldariOriginBundle({ raceKey: "azuriane", aelWorld: "kaelor" });
  assert.equal(kaelor.gpBonus, 0);
  assert.equal(kaelor.scopedGpPools.length, 1);
  assert.equal(kaelor.scopedGpPools[0].filter, "drukhariStims");
  assert.equal(kaelor.scopedGpPools[0].gp, 3);

  const pandaymon = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariDistrict: "dist_pandaymon" });
  assert.equal(pandaymon.gpBonus, 0);
  assert.equal(pandaymon.scopedGpPools[0].filter, "drukhariCombat");

  // Unconditional origin GP stays in gpBonus
  const thorns = computeAeldariOriginBundle({ raceKey: "azuriane", aelBand: "thornsCoronus" });
  assert.equal(thorns.gpBonus, 2);
  const wych = computeAeldariOriginBundle({ raceKey: "drukhari", drukhariFaction: "wych_nasiliya" });
  assert.equal(wych.gpBonus, 2);
  assert.deepEqual(wych.upgradeStartGearQuality, { step: 1, cap: "best" });

  // Kabal of Dying Sun waives Trueborn cost for Kabalite, grants +1500 XP to non-Trueborn Kabalite (updated book)
  const dyingTrue = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "truebornDrukhari", archKey: "drKabalite", drukhariFaction: "kab_umirayushchego_solnca" });
  assert.equal(dyingTrue.waiveTruebornXp, true);
  assert.equal(dyingTrue.bonusXp, 0);

  const dyingKabal = computeAeldariOriginBundle({ raceKey: "drukhari", subKey: "", archKey: "drKabalite", drukhariFaction: "kab_umirayushchego_solnca" });
  assert.equal(dyingKabal.waiveTruebornXp, true);
  assert.equal(dyingKabal.bonusXp, 1500);

  // Reaper's Mirth +8 Fel on Light/Twilight, NOT Night
  const rmLight = computeAeldariOriginBundle({ raceKey: "harlequin", harlequinMasque: "reaperMirth", harlequinRoleMask: "light" });
  assert.equal(rmLight.resolvedMods.fel, 5); // -3 masque + 8 Light bonus
  const rmNight = computeAeldariOriginBundle({ raceKey: "harlequin", harlequinMasque: "reaperMirth", harlequinRoleMask: "night" });
  assert.equal(rmNight.resolvedMods.fel, -3);

  assert.ok(ORIGIN_SCOPED_GP_POOLS.ellarionRaiders && ORIGIN_MECHANICS.dist_muraveynik.removesTraits.includes("Through the Pain"));
});

test("Audit Stage 3 & 6: Light Mask no double-counting, Wrack 3 GP trait upgrade, Muraveynik removes Through Pain, Dying Sun XP waiver", async () => {
  // 1. Harlequin Light Mask: single +1 SPD & +1 Init
  const hqSheet = makeMockSheet();
  const hqCtx = prepareCreationContext(hqSheet, {
    raceKey: "harlequin", harlequinPast: "azuriane", archKey: "hqMime", startingXp: 5000,
    aeldariOrigin: { harlequinMasque: "reaperMirth", harlequinRoleMask: "light" }
  });
  await applyCreationActorState(hqSheet, hqCtx);
  await applyCreationOrigins(hqSheet, hqCtx);
  const roleTrait = hqSheet.actor.items.find(i => i.type === "trait" && /Роль Труппы:/i.test(i.name));
  assert.ok(roleTrait);
  assert.equal(roleTrait.system.effects.speedMod || 0, 0, "Light Mask trait must not hardcode speedMod (would double-count)");
  assert.equal(roleTrait.system.effects.initMod || 0, 0, "Light Mask trait must not hardcode initMod (would double-count)");
  prepareCharacterData(hqSheet.actor);
  // Azuriane past Ag 30 + Unnatural A(4) + Harlequin Дары Цегораха(+2 Ag bonus) => AB=9; SPD=9+1=10 (Acrobatic Mastery halfMove=20, not 22)
  assert.equal(hqSheet.actor.system.traitSpeedMod, 0);
  assert.equal(hqSheet.actor.system.talentInitMod, 4);
  assert.equal(hqSheet.actor.system.harlequinMaskPassive.spdMod, 1);
  assert.equal(hqSheet.actor.system.harlequinMaskPassive.initMod, 1);
  assert.equal(hqSheet.actor.system.movement.halfMove, 20);
  assert.equal(hqSheet.actor.system.initiative, 14);
  const prevGame = globalThis.game;
  globalThis.game = { settings: { get: () => false } };
  try {
    const initRes = initiativePlan(hqSheet.actor);
    // Eldarten(+4) + LightMask(+1) + AB(9) = 14 (not 15!)
    assert.equal(initRes.bonus, 14);
  } finally {
    globalThis.game = prevGame;
  }
  // Reaper's Mirth + Light: base Fel 30 + 5 = 35
  assert.equal(hqSheet.actor.system.characteristics.fel.base, 35);

  // 2. Wrack trait upgrade (Machine (2) -> Machine (4)) + Muraveynik removal
  const wrSheet = makeMockSheet();
  const wrCtx = prepareCreationContext(wrSheet, {
    raceKey: "drukhari", subraceKey: "wrack", archKey: "drKabalite", startingXp: 5000,
    aeldariOrigin: { drukhariDistrict: "dist_muraveynik", wrackTraitUpgrade: "machine4" }
  });
  await applyCreationActorState(wrSheet, wrCtx);
  await applyCreationOrigins(wrSheet, wrCtx);
  assert.ok(wrSheet.actor.items.some(i => i.type === "trait" && /Machine\s*\(4\)/i.test(i.name)));
  assert.ok(!wrSheet.actor.items.some(i => i.type === "trait" && /Machine\s*\(2\)/i.test(i.name)));
  assert.ok(!wrSheet.actor.items.some(i => i.type === "trait" && /Through (?:the )?Pain/i.test(i.name)));

  // 3. Dying Sun waives Trueborn 1500 XP
  const dsSheet = makeMockSheet();
  const dsCtx = prepareCreationContext(dsSheet, {
    raceKey: "drukhari", subraceKey: "truebornDrukhari", archKey: "drKabalite", startingXp: 5000,
    aeldariOrigin: { drukhariFaction: "kab_umirayushchego_solnca" }
  });
  const dsState = await applyCreationActorState(dsSheet, dsCtx);
  assert.equal(dsState.nextSubXp, 0);
});

test("Audit Stage 5: Quality tables, derived runesOfProtection, rarity discounts, and arsenal filters", () => {
  const mkItem = (name, type, quality, isEldar = true, extra = {}) => ({
    name, type, system: { quality, ...(isEldar ? { eldar: true } : { drukhari: true }), ...extra }
  });
  const eldArmorBest = qualityEffects(mkItem("Эльдарская Броня", "armor", "best")).auto;
  assert.equal(eldArmorBest.apAll, 1);
  assert.equal(eldArmorBest.runesOfProtection, 1);

  const eldArmorArts = qualityEffects(mkItem("Эльдарская Броня", "armor", "artisan")).auto;
  assert.equal(eldArmorArts.apAll, 1);
  assert.equal(eldArmorArts.runesOfProtection, 2);

  const eldMeleeBest = qualityEffects(mkItem("Эльдарский Клинок", "weapon", "best", true, { weaponClass: "melee" })).auto;
  assert.deepEqual(eldMeleeBest.grantsPropChoice, ["stepByStep", "duelingWeapon"]);
  const eldMeleeArts = qualityEffects(mkItem("Эльдарский Клинок", "weapon", "artisan", true, { weaponClass: "melee" })).auto;
  assert.deepEqual(eldMeleeArts.grantsProps, ["stepByStep", "duelingWeapon"]);

  const eldShieldArts = qualityEffects(mkItem("Эльдарский Щит", "forcefield", "artisan")).auto;
  assert.equal(eldShieldArts.fateReroll, true);

  // Книга Аэльдари и Книга Аэльдари: Ответвления (актуальная редакция): стрелковое Arts.Q даёт +1 Pen у обеих ветвей.
  const eldRangedArts = qualityEffects(mkItem("Сюрикеновая Катапульта", "weapon", "artisan", true, { weaponClass: "basic" })).auto;
  assert.equal(eldRangedArts.penMod, 1);
  const drRangedArts = qualityEffects(mkItem("Осколочная Винтовка", "weapon", "artisan", false, { weaponClass: "basic" })).auto;
  assert.equal(drRangedArts.penMod, 1);
  assert.equal(drRangedArts.damageMod, 2);
  assert.equal(drRangedArts.reliabilityMod, 4);

  // Derived actor exposes runesOfProtection
  const azSheet = makeMockSheet();
  azSheet.actor.system.race = "azuriane";
  azSheet.actor.items.push({ id: "ar1", type: "armor", name: "Броня Стража", system: { eldar: true, quality: "artisan", equipped: true, body: 4, head: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 } });
  prepareCharacterData(azSheet.actor);
  assert.equal(azSheet.actor.system.absorption.runesOfProtection, 2);

  // Harlequin -2 R on Harlequin items (no stacking Azuriane discount)
  const hqCtx = { raceKey: "harlequin", aeldariOrigin: {} };
  const hqItem = { type: "weapon", name: "Поцелуй Арлекина", system: { availability: 3 } };
  assert.equal(effectiveGearRarity(hqItem, hqCtx, ["Арлекины"]).rarity, 1);

  // Azuriane Drukhari +1 R vs Anherit +0 R
  const drItem = { type: "weapon", name: "Осколочная Винтовка", system: { availability: 1 } };
  assert.equal(effectiveGearRarity(drItem, { raceKey: "azuriane" }, ["Друкхари"]).rarity, 2);
  assert.equal(effectiveGearRarity(drItem, { raceKey: "azuriane", archKey: "aelAnherit" }, ["Друкхари"]).rarity, 1);

  // Neuro-Disruptor & Flip Belt -1 R for Aeldari
  const neuro = { type: "weapon", name: "Нейро-Срыватель / Neuro-Disruptor", system: { availability: 3 } };
  assert.equal(effectiveGearRarity(neuro, { raceKey: "drukhari" }, ["Арлекины"]).rarity, 2);

  // Drukhari allowed Eldar weapon mods (non-psychic) vs blocked psychic Eldar mods
  const sightMod = { type: "weaponMod", name: "Кристальный Прицел", system: { availability: 1 } };
  const psyMod = { type: "weaponMod", name: "Психокостяная Матрица", system: { availability: 2 } };
  assert.equal(isDrukhariAllowedEldarItem(sightMod, { pathJoined: "азуриане" }), true);
  assert.equal(isDrukhariAllowedEldarItem(psyMod, { pathJoined: "азуриане" }), false);
  assert.equal(creationGearDocAllowed(sightMod, { kind: "weaponMod", rarity: 2, allowEldarModsForDrukhari: true }, { raceKey: "drukhari" }, ["Азуриане"]), true);
  assert.equal(creationGearDocAllowed(psyMod, { kind: "weaponMod", rarity: 2, allowEldarModsForDrukhari: true }, { raceKey: "drukhari" }, ["Азуриане"]), false);

  // Aspect Armor request excludes Exarch armor
  const aspectReq = creationGearRequest(0, "Аспектная Броня своего Аспекта", "armor");
  assert.equal(aspectReq.aspectArmorOnly, true);
  assert.equal(aspectReq.noExarch, true);
  assert.equal(creationGearDocAllowed({ type: "armor", name: "Броня Воющей Баньши", system: { availability: 2 } }, aspectReq, { raceKey: "azuriane" }, ["Азуриане", "Аспектная"]), true);
  assert.equal(creationGearDocAllowed({ type: "armor", name: "Броня Экзарха", system: { availability: 3 } }, aspectReq, { raceKey: "azuriane" }, ["Азуриане", "Аспектная"]), false);
});

test("Audit Stage 6 & 7: Eldanar 3+6, Origin Affinities, Twisted Path Unnatural Fel, Psyker class & Non-Seer overload, Origin Elites", async () => {
  // 1. Eldanar persistence & affinity
  const elSheet = makeMockSheet();
  const elCtx = prepareCreationContext(elSheet, {
    raceKey: "azuriane", subraceKey: "eldanar", archKey: "aelEsdainn", startingXp: 5000,
    eldanarFriendlyChars: ["ws", "wp", "ag"],
    eldanarFriendlySkills: ["dodge", "parry", "awareness", "stealth", "psyniscience", "acrobatics"]
  });
  await applyCreationActorState(elSheet, elCtx);
  assert.equal(elSheet.actor.system.psyker.class, "ancientMastery");
  assert.deepEqual(elSheet.actor.system.eldanarFriendlyChars, ["ws", "wp", "ag"]);
  assert.equal(racialAffinityShift(elSheet.actor, "char", "ws").forceCat, "ally");
  assert.equal(racialAffinityShift(elSheet.actor, "skill", "psyniscience").forceCat, "ally");

  // 2. Origin affinity shifts (Zulasa, Drohai, Ultwe, Kostyanye Otvaly)
  const zulActor = { system: { race: "azuriane", world: "zulasa" } };
  assert.equal(racialAffinityShift(zulActor, "talent", "Берсерк").forceCat, "ally");
  const drhActor = { system: { race: "azuriane", world: "drohai" } };
  assert.equal(racialAffinityShift(drhActor, "talent", "Социальное").forceCat, "enemy");
  const ultActor = { system: { race: "azuriane", world: "ultwe" } };
  assert.equal(racialAffinityShift(ultActor, "talent", "Psy Rating").forceCat, "ally");
  const onxActor = { system: { race: "drukhari", drukhariFaction: "kab_oniksovogo_shrama" } };
  assert.equal(applyRacialAffinity("enemy", onxActor, "talent", "Resistance (Psychic Powers)"), "neutral");
  const kosActor = { system: { race: "drukhari", drukhariDistrict: "dist_kostyanye_otvaly" } };
  assert.equal(racialAffinityShift(kosActor, "skill", "Medicae").forceCat, "ally");

  // 3. Twisted Path: Unnatural F = floor(Unnatural A / 2)
  const tpSheet = makeMockSheet();
  tpSheet.actor.system.race = "harlequin";
  tpSheet.actor.system.harlequinPast = "azuriane";
  tpSheet.actor.system.harlequinMasque = "twistedPath";
  tpSheet.actor.system.characteristics.fel.base = 30;
  tpSheet.actor.items.push({ id: "ua", type: "trait", name: "Unnatural Agility (4)", system: { rating: 4, effects: { charBonusStat: "ag", charBonusValue: 4 } } });
  prepareCharacterData(tpSheet.actor);
  assert.equal(tpSheet.actor.system.traitCharBonus.fel, 2);
  assert.equal(tpSheet.actor.system.characteristics.fel.bonus, 5);

  // 4. Non-Seer Aeldari bPR >= 3 overload
  const nonSeer = {
    system: {
      race: "azuriane", archetype: "Рейнджер", paths: [{ key: "ranger", grade: "novice" }],
      characteristics: { int: { total: 35 }, wp: { total: 40 } },
      groupSkills: {}, psyker: { class: "ancientMastery", rating: 3 }
    },
    items: []
  };
  assert.equal(checkEldarNonSeerOverload(nonSeer, 3).active, true);
  assert.equal(checkEldarNonSeerOverload(nonSeer, 3).phenomenaMod, 30);
  assert.equal(checkEldarNonSeerOverload(nonSeer, 3).perilMax, 60);
  // With 2 of 5 (Int >= 50 & WP >= 60) -> bypassed
  nonSeer.system.characteristics.int.total = 55;
  nonSeer.system.characteristics.wp.total = 65;
  assert.equal(checkEldarNonSeerOverload(nonSeer, 3).active, false);
  // Seer Path -> exempt
  const seer = { ...nonSeer, system: { ...nonSeer.system, paths: [{ key: "warlock", grade: "novice" }], characteristics: { int: { total: 30 }, wp: { total: 30 } } } };
  assert.equal(checkEldarNonSeerOverload(seer, 4).active, false);

  // 5. Origin Elite XP discounts & Shattered Mirage Wych unlock
  const strannik = AELDARI_ELITES.find(e => e.name === "Странник Хоека");
  assert.equal(calcEliteXpCost(strannik, { system: { world: "uthuriel", race: "azuriane", eliteArchetypes: [] }, items: [] }), 1500); // 2500 - 1000

  const lamiya = ELITE_ARCHETYPES.find(e => e.name === "Ламия");
  assert.equal(calcEliteXpCost(lamiya, { system: { race: "drukhari", drukhariFaction: "kab_chernoy_slezy", eliteArchetypes: [] }, items: [] }), 2000); // 3000 - 1000

  const shut = AELDARI_ELITES.find(e => /Шут Смерти/i.test(e.name));
  assert.equal(calcEliteXpCost(shut, { system: { race: "harlequin", harlequinMasque: "reaperMirth", harlequinRoleMask: "night", eliteArchetypes: [] }, items: [] }), 2000); // 3500 - 1500

  const wychElite = ELITE_ARCHETYPES.find(e => e.name === "Ведьма");
  assert.equal(eliteRaceMatch(wychElite, { system: { race: "harlequin", harlequinMasque: "shatteredMirage" } }), true);
});
