// tests/wave4-aspects-tech.test.mjs
// Комплексный набор тестов Wave 4C:
//  • 10 Воинских Аспектов + 5 (+1) Малых Аспектов + 6 Путей Видящих + Гражданские Пути
//  • Маска Войны (Анн-тхаг) и рантайм-API (resolveAeldariPathPassives, aeldariPathTestMods, aeldariPathAttackMods)
//  • Скидка Пути Изгоя (−1000 XP на Корсаров / Рейнджеров) в module/helpers/elites.mjs
//  • 169/169 кураторских переопределений Техночудес + трекер Логис-Данных (ЛД) в tech-effects.mjs
//  • Строгие проверки слоёв L1, отсутствия кириллических \b/\w и лимитов строк.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { AZURIANE_PATHS } from "../module/constants/aeldari-paths.mjs";
import { AELDARI_ELITES } from "../module/constants/elite-archetypes-aeldari.mjs";
import { TECH_POWERS_LIBRARY } from "../module/constants/tech-powers-library.mjs";
import { NL_CRYPTEK_RITES } from "../module/nightlords/library.mjs";
import {
  WARRIOR_ASPECT_SPECS,
  MINOR_ASPECT_SPECS,
  SEER_PATH_SPECS,
  CIVILIAN_PATH_SPECS,
  resolveWarMaskState,
  resolveAeldariPathPassives,
  aeldariPathTestMods,
  aeldariPathAttackMods,
  isOutcastDiscountElite
} from "../module/constants/warrior-aspects-mechanics.mjs";
import {
  TECH_CURATED_OVERRIDES,
  CURATED_TECH_OVERRIDES,
  lookupTechOverride,
  mergeTechCuratedOverride,
  resolveLogisDataState,
  computeLogisDataChange
} from "../module/constants/tech-curated-overrides.mjs";
import {
  evaluateTechEffects,
  buildTechSummaryChips
} from "../module/combat/tech-effects.mjs";
import { calcEliteXpCost } from "../module/helpers/elites.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor({
  race = "azuriane",
  archetype = "",
  paths = [],
  eliteArchetypes = [],
  chars = {},
  skills = {},
  groupSkills = {},
  psyRating = 0,
  items = [],
  flags = {}
} = {}) {
  const characteristics = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    const base = chars[k]?.base ?? (typeof chars[k] === "number" ? chars[k] : 40);
    const sup = chars[k]?.supernatural ?? 0;
    characteristics[k] = {
      base,
      total: base,
      supernatural: sup,
      bonus: Math.floor(base / 10) + sup
    };
  }
  return {
    id: "w4c-actor",
    name: "Test Aeldari / Magos",
    type: "character",
    items,
    flags: { "warhammer-dbc": { ...flags } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: {
      race,
      archetype,
      paths,
      eliteArchetypes,
      characteristics,
      skills,
      groupSkills,
      psyker: { rating: psyRating, baseRating: psyRating, currentRating: psyRating }
    }
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. WARRIOR ASPECTS (10/10), MINOR ASPECTS, SEER PATHS (6/6), CIVILIAN PATHS
// ═════════════════════════════════════════════════════════════════════════════

test("1. All 10 Warrior Aspects, 5+ Minor Aspects, 6 Seer Paths and key Civilian Paths match AZURIANE_PATHS 1:1", () => {
  const expectedWarrior = [
    "banshee", "warpspider", "scorpion", "avenger", "firedragon",
    "swoopinghawk", "shiningspear", "darkreaper", "shadowspectre", "eagle"
  ];
  assert.deepEqual(Object.keys(WARRIOR_ASPECT_SPECS).sort(), [...expectedWarrior].sort());
  for (const k of expectedWarrior) {
    assert.ok(AZURIANE_PATHS[k], `Missing ${k} in AZURIANE_PATHS`);
    assert.equal(AZURIANE_PATHS[k].group, "Путь Воина");
  }

  for (const k of ["blindingClaws", "slicingOrbs", "crystalDragons", "goldenRaptors", "coiledSerpents"]) {
    assert.ok(MINOR_ASPECT_SPECS[k], `Missing minor aspect ${k}`);
    assert.equal(AZURIANE_PATHS[k]?.group, "Малые Аспекты");
  }

  const expectedSeers = ["warlock", "spiritseer", "bonesinger", "farseer", "wayseer", "civilPsyker"];
  assert.deepEqual(Object.keys(SEER_PATH_SPECS).sort(), [...expectedSeers].sort());
  for (const k of expectedSeers) {
    assert.equal(AZURIANE_PATHS[k]?.group, "Путь Видящих");
  }

  for (const k of ["outcast", "artisan", "vaul", "titanHelm"]) {
    assert.ok(CIVILIAN_PATH_SPECS[k], `Missing civilian path ${k}`);
    assert.ok(AZURIANE_PATHS[k], `Missing ${k} in AZURIANE_PATHS`);
  }
});

test("2. All 10 Warrior Aspects: 2-attack limit, Walker/Exarch states, testMods & attackMods", () => {
  const shuriken = { name: "Shuriken Catapult", system: { weaponType: "shuriken", weaponClass: "basic" } };
  const powerSword = { name: "Силовой меч", system: { weaponType: "power", weaponClass: "melee" } };
  const spinner = { name: "Death Spinner", system: { weaponType: "monofilament", weaponClass: "basic" } };
  const fusion = { name: "Fusion Gun", system: { weaponType: "melta", weaponClass: "basic" } };
  const flamer = { name: "Dragon's Breath Flamer", system: { weaponType: "flame", weaponClass: "basic" } };
  const lance = { name: "Laser Lance", system: { weaponType: "laser", weaponClass: "melee" } };
  const reaper = { name: "Reaper Launcher", system: { weaponType: "launcher", weaponClass: "heavy" } };
  const prism = { name: "Prism Rifle", system: { weaponType: "energy", weaponClass: "basic", weaponProps: [{ key: "prisma" }] } };

  // 1) Howling Banshees
  const banshee = makeActor({
    paths: [{ key: "banshee", grade: "lost", active: true }],
    skills: { acrobatics: { rank: "mastery" } }
  });
  const bPass = resolveAeldariPathPassives(banshee);
  assert.equal(bPass.isWalkingAspect, true);
  assert.equal(bPass.exarch, true);
  assert.equal(bPass.maxAttacks, 2);
  assert.ok(bPass.maxAttacksNote.includes("2"));
  assert.ok(aeldariPathTestMods(banshee, { skillKey: "dodge" }).some(m => m.mod === 10));
  assert.ok(aeldariPathTestMods(banshee, { charKey: "ws" }).some(m => m.mod === 40));
  const bAtk = aeldariPathAttackMods(banshee, { isMelee: true, weapon: powerSword, jumpedMeters: 12, targetBansheeMasked: true, bansheeStupor: true });
  assert.equal(bAtk.maxAttacks, 2);
  assert.equal(bAtk.dmg, 4); // floor(12 / 3) = 4
  assert.equal(bAtk.hitMod, 40);
  assert.ok(bAtk.notes.some(n => n.includes("равными 10")));

  // 2) Warp Spiders
  const spider = makeActor({
    paths: [{ key: "warpspider", grade: "lost", active: true }],
    skills: { psyniscience: { rank: "expert" } }
  });
  assert.ok(aeldariPathTestMods(spider, { charKey: "wp" }).some(m => m.mod === 30));
  assert.ok(aeldariPathTestMods(spider, { charKey: "wp" }).some(m => m.mod === 30 && /Psyniscience/.test(m.label)));
  assert.ok(aeldariPathTestMods(spider, { skillKey: "stealth" }).some(m => m.mod === 20));
  const spAtk = aeldariPathAttackMods(spider, { isMelee: false, weapon: spinner, pointBlank: true, weaponLimbs: 2 });
  assert.equal(spAtk.maxAttacks, 2);
  assert.equal(spAtk.hitMod, 10);
  assert.equal(spAtk.bonusDice, 1);

  // 3) Striking Scorpions
  const scorp = makeActor({
    paths: [{ key: "scorpion", grade: "lost", active: true }],
    chars: { per: { base: 50, supernatural: 2 } },
    skills: { stealth: { rank: "expert" } } // +30 -> +3 Dmg
  });
  assert.ok(aeldariPathTestMods(scorp, { skillKey: "stealth" }).some(m => m.mod === 20));
  const scAtk = aeldariPathAttackMods(scorp, { isMelee: true, weapon: powerSword });
  assert.equal(scAtk.maxAttacks, 2);
  assert.equal(scAtk.dmg, 5); // 3 (Stealth +30) + 2 (Unnatural P)

  // 4) Dire Avengers
  const avenger = makeActor({
    paths: [{ key: "avenger", grade: "lost", active: true }],
    groupSkills: { commonLore: [{ specialty: "War", rank: "veteran" }] } // +20
  });
  assert.ok(aeldariPathTestMods(avenger, { skillKey: "awareness" }).some(m => m.mod === 20));
  assert.ok(aeldariPathTestMods(avenger, { skillKey: "command" }).some(m => m.mod === 20 && m.auto === true));
  assert.ok(aeldariPathTestMods(avenger, { skillKey: "commonLore", spec: "War" }).some(m => m.mod === 10 && m.adv === true));
  const avAtk = aeldariPathAttackMods(avenger, { isMelee: false, weapon: shuriken, rofMode: "semi", targetPinned: true });
  assert.equal(avAtk.maxAttacks, 2);
  assert.equal(avAtk.hitMod, 20);

  // 5) Fire Dragons
  const dragon = makeActor({ paths: [{ key: "firedragon", grade: "master", active: true }] });
  assert.ok(aeldariPathTestMods(dragon, { skillKey: "techUse" }).some(m => m.mod === 10));
  const fdFlame = aeldariPathAttackMods(dragon, { isMelee: false, weapon: flamer });
  assert.equal(fdFlame.maxAttacks, 2);
  assert.equal(fdFlame.targetEvadeMod, -15);
  const fdFusion = aeldariPathAttackMods(dragon, { isMelee: false, weapon: fusion, targetIsVehicle: true });
  assert.equal(fdFusion.ignoreMeltaImmunity, true);

  // 6) Swooping Hawks
  const hawk = makeActor({ paths: [{ key: "swoopinghawk", grade: "next", active: true }], chars: { ag: 50 } });
  assert.equal(resolveAeldariPathPassives(hawk).speedMod, 5);
  assert.ok(aeldariPathTestMods(hawk, { skillKey: "dodge" }).some(m => m.mod === 10));
  const hkAtk = aeldariPathAttackMods(hawk, { isMelee: false, airborne: true });
  assert.equal(hkAtk.maxAttacks, 2);
  assert.equal(hkAtk.hitMod, 10);

  // 7) Shining Spears
  const spear = makeActor({ paths: [{ key: "shiningspear", grade: "lost", active: true }], chars: { ws: 60 } });
  const shAtk = aeldariPathAttackMods(spear, { isMelee: true, weapon: lance, mounted: true, targetIsChampion: true });
  assert.equal(shAtk.maxAttacks, 2);
  assert.equal(shAtk.bonusDice, 1);
  assert.equal(shAtk.pen, 6);
  assert.ok(shAtk.addProps.some(p => p.key === "devastating" && p.rating === 1));

  // 8) Dark Reapers
  const dReaper = makeActor({ paths: [{ key: "darkreaper", grade: "lost", active: true }], chars: { bs: 60 } });
  assert.ok(aeldariPathTestMods(dReaper, { charKey: "bs" }).some(m => m.mod === 20));
  const drAtk = aeldariPathAttackMods(dReaper, { isMelee: false, weapon: reaper, targetPinned: true });
  assert.equal(drAtk.maxAttacks, 2);
  assert.equal(drAtk.dmg, 6);
  assert.equal(drAtk.hitMod, 20);
  assert.equal(drAtk.ignoreCover, true);
  assert.equal(drAtk.halveBsPenalties, true);

  // 9) Shadow Spectres
  const spectre = makeActor({ paths: [{ key: "shadowspectre", grade: "master", active: true }] });
  assert.ok(aeldariPathTestMods(spectre, { skillKey: "stealth" }).some(m => m.mod === 10));
  assert.ok(aeldariPathTestMods(spectre, { skillKey: "techUse" }).some(m => m.mod === 10));
  const ssAtk = aeldariPathAttackMods(spectre, { isMelee: false, weapon: prism, ghostlightActive: true });
  assert.equal(ssAtk.bonusDice, 1);

  // 10) Crimson Hunters / Eagle Pilots (canonical key "eagle" + alias "crimsonHunter")
  const hunter = makeActor({ paths: [{ key: "crimsonHunter", grade: "master", active: true }] });
  const hPass = resolveAeldariPathPassives(hunter);
  assert.equal(hPass.activeAspects[0].key, "eagle");
  assert.ok(aeldariPathTestMods(hunter, { skillKey: "operate", spec: "Aeronautica" }).some(m => m.mod === 10));
  assert.equal(aeldariPathAttackMods(hunter, { isMelee: false, targetIsVehicle: true }).hitMod, 10);

  // Verify exact talentTestMods row contract on every emitted testMod
  const sampleMods = aeldariPathTestMods(avenger, { skillKey: "command" });
  for (const row of sampleMods) {
    for (const prop of ["key", "talent", "label", "mod", "adv", "dis", "deg", "degX2", "auto", "group", "note"]) {
      assert.ok(prop in row, `Missing talentTestMods field '${prop}'`);
    }
  }
});

test("3. Minor Aspects (5+1), Seer Paths (6), Civilian Paths (Outcast/Artisan/Vaul/TitanHelm) & War Mask", () => {
  // Minor Aspects
  const plasma = { name: "Plasma Gun", system: { weaponType: "plasma", weaponClass: "basic" } };
  const thrown = { name: "Slicing Disc", system: { weaponType: "exotic", weaponClass: "thrown" } };
  const bc = makeActor({ paths: [{ key: "blindingClaws", grade: "next" }] });
  assert.equal(aeldariPathAttackMods(bc, { isMelee: false, weapon: plasma }).hitMod, 10);

  const so = makeActor({ paths: [{ key: "slicingOrbs", grade: "lost" }], chars: { bs: 50 } });
  const soAtk = aeldariPathAttackMods(so, { isMelee: false, weapon: thrown, aimed: true, targetFlanked: true });
  assert.equal(soAtk.hitMod, 10);
  assert.equal(soAtk.targetEvadeMod, -20);
  assert.equal(soAtk.dmg, 10); // BS.b (5) × 2 (aimed + flanked)
  assert.ok(soAtk.addProps.some(p => p.key === "eldarAccurate"));
  assert.ok(soAtk.addProps.some(p => p.key === "eldarPrecise"));

  const cd = makeActor({ paths: [{ key: "crystalDragons", grade: "next" }] });
  assert.ok(aeldariPathTestMods(cd, { skillKey: "trade", spec: "Chymist" }).some(m => m.mod === 30));
  assert.ok(aeldariPathTestMods(cd, { skillKey: "athletics" }).some(m => m.adv === true));

  const gr = makeActor({ paths: [{ key: "goldenRaptors", grade: "master" }] });
  assert.ok(aeldariPathTestMods(gr, { skillKey: "parry" }).some(m => m.mod === 10));

  const cs = makeActor({ paths: [{ key: "coiledSerpents", grade: "master" }] });
  assert.ok(aeldariPathTestMods(cs, { skillKey: "scrutiny" }).some(m => m.mod === 20 && m.auto === true));

  // Seer Paths (all 6)
  const witchBlade = { name: "Witchblade / Ведьмин клинок", system: { weaponType: "psychic", weaponClass: "melee" } };
  const warlock = makeActor({ paths: [{ key: "warlock", grade: "lost" }], psyRating: 5 });
  assert.equal(resolveAeldariPathPassives(warlock).unnaturalBonus.wp, 4);
  assert.ok(aeldariPathTestMods(warlock, { skillKey: "command" }).some(m => m.mod === 25));
  const wlAtk = aeldariPathAttackMods(warlock, { isMelee: true, weapon: witchBlade });
  assert.equal(wlAtk.pen, 3); // ceil(5/2)
  assert.ok(wlAtk.addProps.some(p => p.key === "sanctified"));

  const spirit = makeActor({ paths: [{ key: "spiritseer", grade: "master" }] });
  assert.ok(aeldariPathTestMods(spirit, { skillKey: "techUse" }).some(m => /конструкт/i.test(m.label)));

  const bone = makeActor({ paths: [{ key: "bonesinger", grade: "next" }], psyRating: 4 });
  assert.ok(aeldariPathTestMods(bone, { skillKey: "forbiddenLore", spec: "Bonesinger" }).some(m => m.mod === 20));

  const farseer = makeActor({ paths: [{ key: "farseer", grade: "lost" }], psyRating: 6 });
  assert.equal(resolveAeldariPathPassives(farseer).unnaturalBonus.wp, 6);
  assert.ok(aeldariPathTestMods(farseer, { skillKey: "command" }).some(m => m.mod === 30));

  const wayseer = makeActor({ paths: [{ key: "wayseer", grade: "lost" }] });
  assert.ok(aeldariPathTestMods(wayseer, { skillKey: "forbiddenLore", spec: "SercamBelach" }).some(m => m.mod === 30 && m.auto === true));

  const civPsy = makeActor({ paths: [{ key: "civilPsyker", grade: "master" }], psyRating: 4, flags: { civilPsykerSkill: "medicae" } });
  assert.ok(aeldariPathTestMods(civPsy, { skillKey: "medicae" }).some(m => m.mod === 12 && m.auto === true));

  // Civilian Paths: Outcast, Artisan, Vaul, Titan Helm
  const civActor = makeActor({
    paths: [
      { key: "outcast", grade: "master", active: false },
      { key: "artisan", grade: "novice", active: false },
      { key: "vaul", grade: "master", active: false },
      { key: "titanHelm", grade: "next", active: true }
    ]
  });
  const civPass = resolveAeldariPathPassives(civActor);
  assert.equal(civPass.outcastEliteDiscount, 1000);
  assert.equal(aeldariPathAttackMods(civActor, { isMelee: false, aimed: true }).deg, 1);
  assert.equal(aeldariPathAttackMods(civActor, { isMelee: false, aimed: false }).deg, 0);
  assert.ok(aeldariPathTestMods(civActor, { skillKey: "techUse" }).some(m => m.mod === 20 && /модификац/i.test(m.label)));
  assert.ok(aeldariPathTestMods(civActor, { skillKey: "trade" }).some(m => m.mod === 30 && /R3/i.test(m.label)));
  assert.ok(aeldariPathTestMods(civActor, { skillKey: "operate" }).some(m => m.mod === 10 && /Титана/i.test(m.label)));
  assert.equal(aeldariPathAttackMods(civActor, { isMelee: false, pilotingWalker: true }).hitMod, 10);

  // War Mask (Маска Войны)
  const civilianOnly = makeActor({ paths: [{ key: "artisan", grade: "novice" }], flags: { warMaskActive: true } });
  assert.equal(resolveWarMaskState(civilianOnly).available, false);
  assert.equal(resolveWarMaskState(civilianOnly).warMaskActive, false);

  const maskOff = makeActor({ paths: [{ key: "banshee", grade: "novice" }], flags: { warMaskActive: false } });
  const wmOff = resolveWarMaskState(maskOff);
  assert.equal(wmOff.available, true);
  assert.equal(wmOff.warMaskOff, true);
  assert.equal(wmOff.fearImmune, false);
  assert.equal(aeldariPathTestMods(maskOff, { skillKey: "charm" }).length, 0);

  const maskOn = makeActor({ paths: [{ key: "banshee", grade: "next" }], flags: { warMaskActive: true } });
  const wmOn = resolveWarMaskState(maskOn);
  assert.equal(wmOn.available, true);
  assert.equal(wmOn.warMaskActive, true);
  assert.equal(wmOn.warMaskOff, false);
  assert.equal(wmOn.fearImmune, true);
  assert.equal(wmOn.insanityImmune, true);
  assert.equal(wmOn.combatHorrorImmune, true);
  assert.equal(wmOn.moraleMod, 10);
  assert.equal(wmOn.socialPenalty, -10);
  assert.ok(aeldariPathTestMods(maskOn, { charKey: "wp" }).some(m => m.mod === 10 && /Маска Войны/.test(m.label)));
  assert.ok(aeldariPathTestMods(maskOn, { charKey: "wp" }).some(m => m.mod === 30 && /Ярости/.test(m.label)));
  assert.ok(aeldariPathTestMods(maskOn, { skillKey: "charm" }).some(m => m.mod === -10 && m.auto === true));
  assert.ok(aeldariPathTestMods(maskOn, { skillKey: "scrutiny" }).some(m => m.mod === -10 && m.auto === true));

  // Exarch also unlocks War Mask with permanentFrenzy
  const exarchActor = makeActor({ eliteArchetypes: [{ name: "Экзарх Аспекта" }], flags: { warMaskActive: true } });
  const wmEx = resolveWarMaskState(exarchActor);
  assert.equal(wmEx.available, true);
  assert.equal(wmEx.warMaskActive, true);
  assert.equal(wmEx.permanentFrenzy, true);
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. OUTCAST −1000 XP DISCOUNT IN module/helpers/elites.mjs
// ═════════════════════════════════════════════════════════════════════════════

test("4. Outcast path −1000 XP discount for Corsair & Ranger elites is wired into calcEliteXpCost", () => {
  const findElite = (name) => AELDARI_ELITES.find(e => e.name === name);
  const outcastMaster = makeActor({ paths: [{ key: "outcast", grade: "master" }] });
  const outcastNext = makeActor({ paths: [{ key: "outcast", grade: "next" }] });
  const noOutcast = makeActor({ paths: [{ key: "banshee", grade: "master" }] });

  // Matching checks
  for (const okName of ["Барон Корсаров", "Феларх", "Присягнувшие Клинки", "Следопыт", "Странник Хоека", "Corsair", "Ranger", "Анратхе", "Эшаирр"]) {
    assert.equal(isOutcastDiscountElite(outcastMaster, okName), true, `Expected true for ${okName}`);
    assert.equal(isOutcastDiscountElite(outcastNext, okName), false, `Outcast next must NOT grant master discount for ${okName}`);
    assert.equal(isOutcastDiscountElite(noOutcast, okName), false);
  }
  for (const nonMatch of ["Экзарх Аспекта", "Высший Провидец", "Архонт", "Инквизитор"]) {
    assert.equal(isOutcastDiscountElite(outcastMaster, nonMatch), false, `Non-corsair/ranger ${nonMatch} must not match`);
  }

  // Exact XP cost verification in calcEliteXpCost
  assert.equal(calcEliteXpCost(findElite("Барон Корсаров"), noOutcast, { slotIndex: 0 }), 3000);
  assert.equal(calcEliteXpCost(findElite("Барон Корсаров"), outcastMaster, { slotIndex: 0 }), 2000);

  assert.equal(calcEliteXpCost(findElite("Феларх"), noOutcast, { slotIndex: 0 }), 1500);
  assert.equal(calcEliteXpCost(findElite("Феларх"), outcastMaster, { slotIndex: 0 }), 500);

  assert.equal(calcEliteXpCost(findElite("Присягнувшие Клинки"), noOutcast, { slotIndex: 0 }), 4000);
  assert.equal(calcEliteXpCost(findElite("Присягнувшие Клинки"), outcastMaster, { slotIndex: 0 }), 3000);

  assert.equal(calcEliteXpCost(findElite("Странник Хоека"), noOutcast, { slotIndex: 0 }), 2500);
  assert.equal(calcEliteXpCost(findElite("Странник Хоека"), outcastMaster, { slotIndex: 0 }), 1500);

  // Следопыт: 6500 base − 1500 (3 steps of outcast) = 5000, then −1000 outcast master = 4000; floor stays 1000 at 40 centuries
  assert.equal(calcEliteXpCost(findElite("Следопыт"), outcastMaster, { slotIndex: 0 }), 4000);
  assert.equal(calcEliteXpCost(findElite("Следопыт"), outcastMaster, { slotIndex: 0, centuries: 40 }), 1000);
  // Outcast next stays unchanged (no premature discount)
  assert.equal(calcEliteXpCost(findElite("Следопыт"), outcastNext, { slotIndex: 0 }), 5500);
  // Non-corsair/ranger unaffected
  assert.equal(calcEliteXpCost(findElite("Экзарх Аспекта"), outcastMaster, { slotIndex: 0 }), 4000);
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. TECH-MIRACLES CURATED OVERRIDES (169/169 = 100%) & LOGIS-DATA TRACKER
// ═════════════════════════════════════════════════════════════════════════════

test("5. TECH_CURATED_OVERRIDES covers 100% (160/160 core + 9/9 Cryptek = 169) and lookupTechOverride resolves EN/RU/slug", () => {
  assert.equal(CURATED_TECH_OVERRIDES, TECH_CURATED_OVERRIDES);
  const allPowers = [...TECH_POWERS_LIBRARY, ...NL_CRYPTEK_RITES];
  assert.equal(allPowers.length, 169);

  const missing = allPowers.filter(p => !TECH_CURATED_OVERRIDES[p.name]).map(p => p.name);
  assert.deepEqual(missing, [], `Uncovered tech miracles: ${missing.join(", ")}`);

  // Every Logis miracle (8/8) has logisData metadata
  const logisPowers = TECH_POWERS_LIBRARY.filter(p => p.system.subtype === "Логис");
  assert.equal(logisPowers.length, 8);
  for (const p of logisPowers) {
    assert.ok(TECH_CURATED_OVERRIDES[p.name]?.logisData, `Missing logisData on ${p.name}`);
  }

  // lookupTechOverride by slug, EN name, RU name, full name, and item object
  assert.equal(lookupTechOverride("logis-input")?.key, "Logis Input / Логис Ввод");
  assert.equal(lookupTechOverride("Shroudpsalm")?.key, "Shroudpsalm / Саванпсалм");
  assert.equal(lookupTechOverride("Саванпсалм")?.key, "Shroudpsalm / Саванпсалм");
  assert.equal(lookupTechOverride("Проклятье Трещин")?.key, "Maledict of Cracks / Проклятье Трещин");
  assert.equal(lookupTechOverride("canticle-of-the-craft")?.key, "Canticle of the Craft / Славословие Ремесла");
  assert.equal(lookupTechOverride({ name: "Invocation of Machine Wrath" })?.key, "Invocation of Machine Wrath / Обращение к Машинному Гневу");
  assert.equal(lookupTechOverride({ system: { slug: "doctrina-lorentica" } })?.key, "Doctrina Lorentica / Доктрина Лорентика");
  assert.equal(lookupTechOverride("Несуществующее Техночудо"), null);
});

test("6. evaluateTechEffects auto-merges TECH_CURATED_OVERRIDES on bare/legacy items & respects autoGenerated:false", () => {
  const magos = makeActor({
    race: "human",
    chars: { int: 55 }, // I.b = 5
    skills: { logic: { rank: "veteran" } }
  });

  // Bare legacy items with empty effects must still evaluate full curated mechanics!
  const shroud = evaluateTechEffects({ name: "Shroudpsalm / Саванпсалм", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.ok(shroud.testMods.some(tm => tm.scope === "evade" && tm.mod === 20));
  assert.ok(shroud.notes.length > 0);

  const canticle = evaluateTechEffects({ name: "Canticle of the Craft", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(canticle.weaponBuff.enabled, true);
  assert.ok(canticle.weaponBuff.addProps.some(p => p.key === "extreme" && p.rating === 1));

  const wrath = evaluateTechEffects({ name: "Invocation of Machine Wrath", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(wrath.speedMod, 2);
  assert.equal(wrath.rerollRule, "fail");

  const cracks = evaluateTechEffects({ name: "Maledict of Cracks", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(cracks.armourAll, -3); // -ceil(5/2) = -3

  const lorentica = evaluateTechEffects({ name: "Doctrina Lorentica", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(lorentica.charValueBonuses.length, 4);
  assert.ok(lorentica.charValueBonuses.every(b => b.value === 10)); // 2 * I.b(5)

  const holoHost = evaluateTechEffects({ name: "Holographic Host", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(holoHost.forceFieldRating, 70);

  const watchtower = evaluateTechEffects({ name: "Psalm of the Watchtower", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(watchtower.initMod, 5); // I.b

  const koriel = evaluateTechEffects({ name: "Library of Elder Koriel", type: "techPower", system: { effects: {} } }, { actor: magos });
  assert.equal(koriel.charDamageStat, "int");
  assert.equal(koriel.charDamageFormula, "2d10");

  // Respects manual GM edits (autoGenerated: false)
  const manual = {
    name: "Shroudpsalm / Саванпсалм",
    type: "techPower",
    system: { effects: { autoGenerated: false, armourAll: 7 } }
  };
  const { merged } = mergeTechCuratedOverride(manual);
  assert.equal(merged, manual);
  const manualEv = evaluateTechEffects(manual, { actor: magos });
  assert.equal(manualEv.armourAll, 7);
  assert.equal(manualEv.testMods.length, 0);
});

test("7. Logis-Data (ЛД) Tracker: resolveLogisDataState, computeLogisDataChange & evaluateTechEffects scaling", () => {
  const logisItem = { name: "Logis Input / Логис Ввод", type: "techPower", system: { subtype: "Логис" } };

  // Logic skill cap (+0→1, +10→2, +20→3, +30→4, Mastery→5)
  const magosVet = makeActor({
    race: "human",
    chars: { int: 55 },
    skills: { logic: { rank: "veteran" } }, // max 3
    items: [logisItem],
    flags: { logisData: { cur: 1 } }
  });
  const st1 = resolveLogisDataState(magosVet);
  assert.equal(st1.hasLogis, true);
  assert.equal(st1.cur, 1);
  assert.equal(st1.max, 3);
  assert.equal(st1.bonusPerLd, 10);

  // Fallback max = max(1, I.b) when Logic skill absent
  const magosFallback = makeActor({
    race: "human",
    chars: { int: 60 }, // I.b = 6
    items: [{ name: "Logis Engine", type: "implant", system: {} }],
    flags: { logisData: { cur: 4 } }
  });
  const stFb = resolveLogisDataState(magosFallback);
  assert.equal(stFb.hasLogis, true);
  assert.equal(stFb.max, 6);
  assert.equal(stFb.cur, 4);

  // Logis Input gain: 1 DoS → +1, 4 DoS → +2, 7 DoS → +3 (clamped to max)
  const g1 = computeLogisDataChange(magosVet, "Logis Input", { dos: 1 });
  assert.equal(g1.gained, 1);
  assert.equal(g1.delta, 1);
  assert.equal(g1.nextCur, 2);

  const g4 = computeLogisDataChange(magosVet, "Logis Input", { dos: 4 });
  assert.equal(g4.gained, 2);
  assert.equal(g4.nextCur, 3); // capped at max=3

  const g7 = computeLogisDataChange(magosVet, "Logis Input", { dos: 7 });
  assert.equal(g7.gained, 2); // rawGain 3 capped by remaining room 2
  assert.equal(g7.nextCur, 3);

  // Logis Routine & Logis Clairvoyance scale by cur × 10 in evaluateTechEffects
  const magosFull = makeActor({
    race: "human",
    chars: { int: 55 },
    skills: { logic: { rank: "expert" } }, // max 4
    items: [logisItem],
    flags: { logisData: { cur: 3 } }
  });
  const routineEv = evaluateTechEffects({ name: "Logis Routine", type: "techPower", system: { effects: {} } }, { actor: magosFull });
  assert.equal(routineEv.logisData.ldBonus, 30);
  assert.equal(routineEv.testMods[0].mod, 30);
  assert.ok(buildTechSummaryChips(routineEv, {}).some(c => /ЛД/.test(c.text)));

  const clairEv = evaluateTechEffects({ name: "Logis Clairvoyance", type: "techPower", system: { effects: {} } }, { actor: magosFull });
  assert.equal(clairEv.testMods[0].scope, "evade");
  assert.equal(clairEv.testMods[0].mod, 30);

  // Logis Prophecy scales by cur × 5 + extraReactions
  const prophEv = evaluateTechEffects({ name: "Logis Prophecy", type: "techPower", system: { effects: {} } }, { actor: magosFull });
  assert.equal(prophEv.extraReactions, 1);
  assert.equal(prophEv.testMods[0].mod, 15);
  assert.equal(prophEv.logisData.targetEvadePenalty, -15);

  // Logis Clarity spends 1 ЛД
  const clarityChg = computeLogisDataChange(magosFull, "Logis Clarity");
  assert.equal(clarityChg.spent, 1);
  assert.equal(clarityChg.delta, -1);
  assert.equal(clarityChg.nextCur, 2);
  assert.equal(clarityChg.canExecute, true);

  // Logarithm of Certainty spends X ЛД (3 ЛД → 9 DoS auto-success, −15 enemy evade)
  const logCert = computeLogisDataChange(magosFull, "Logarithm of Certainty", { x: 3 });
  assert.equal(logCert.spent, 3);
  assert.equal(logCert.delta, -3);
  assert.equal(logCert.nextCur, 0);
  assert.equal(logCert.autoSuccessDos, 9);
  assert.equal(logCert.targetEvadePenalty, -15);

  // Zero ЛД blocks spend powers safely
  const emptyMagos = makeActor({ race: "human", chars: { int: 50 }, flags: { logisData: { cur: 0 } } });
  const cantClarity = computeLogisDataChange(emptyMagos, "Logis Clarity");
  assert.equal(cantClarity.canExecute, false);
  assert.equal(cantClarity.spent, 0);
  assert.equal(cantClarity.nextCur, 0);
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. L1 LAYER PURITY, NO CYRILLIC \b/\w REGEXES, LINE CAPS
// ═════════════════════════════════════════════════════════════════════════════

test("8. Architectural purity: L1 imports-only, zero Cyrillic \\b/\\w regexes, facade <= 100 lines", () => {
  const l1Files = [
    "module/constants/warrior-aspects-mechanics.mjs",
    "module/constants/tech-curated-overrides.mjs"
  ];
  const impRe = /(?:import\s+[\s\S]*?\s+from\s+|export\s+[\s\S]*?\s+from\s+)["']([^"']+)["']/g;
  for (const rel of l1Files) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    let m;
    impRe.lastIndex = 0;
    while ((m = impRe.exec(src)) !== null) {
      assert.ok(m[1].startsWith("./") && !m[1].includes("../"), `L1 purity violation in ${rel}: "${m[1]}"`);
    }
  }

  const allOwned = [
    "module/constants/warrior-aspects-mechanics.mjs",
    "module/constants/tech-curated-overrides.mjs",
    "module/combat/tech-effects.mjs",
    "module/helpers/elites.mjs"
  ];
  for (const rel of allOwned) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(!/\\b[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\b/.test(src), `Cyrillic \\b found in ${rel}`);
    assert.ok(!/\\w[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\w/.test(src), `Cyrillic \\w found in ${rel}`);
  }

  const techEffectsLines = fs.readFileSync(path.join(root, "module/combat/tech-effects.mjs"), "utf8").split(/\r?\n/).length;
  assert.ok(techEffectsLines <= 100, `tech-effects.mjs must stay <= 100 lines (got ${techEffectsLines})`);
  const elitesLines = fs.readFileSync(path.join(root, "module/helpers/elites.mjs"), "utf8").split(/\r?\n/).length;
  assert.ok(elitesLines <= 900, `elites.mjs must stay <= 900 lines (got ${elitesLines})`);
});
