import test from "node:test";
import assert from "node:assert/strict";

import { RACES, SUBRACE_DATA, AELDARI_RACES, ANCIENT_MASTERY_RACES } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { AZURIANE_PATHS, computePathPassives } from "../module/constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../module/constants/aeldari-path-book.mjs";
import { bonusPathStepsForXp, startingPathStepsForXp, lostChanceThreshold, gradeFacts, pathSkillStatus } from "../module/constants/aeldari-path-engine.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { HAEM_STAGES, haemState, isHaemonculus, resolveHardenedSkinAP } from "../module/constants/haemonculus.mjs";
import { isHelmetCapableArmor } from "../module/constants/power-armour-history.mjs";
import { evaluateActorRadiationReduction } from "../module/regions/tactical-regions.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";
import { ARMOR_FIELD_SUITS } from "../module/constants/drukhari-armor-fields.mjs";
import { ELDAR_SHIELDS } from "../module/constants/shields.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { PSY_PATHS } from "../module/constants/psyker.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { BESTIARY_LIBRARY } from "../module/constants/bestiary-library.mjs";
import { VEHICLE_WEAPONS } from "../module/constants/vehicle-weapons-library.mjs";
import { TALENT_MECH, eldarAgilityBonus, cruelDesireReactions } from "../module/constants/talent-mechanics.mjs";
import {
  pointBuyCost, pointBuyBudget, charShiftBudget, applyCharShifts,
  requiredPathKeys, isNoAlignRace, parseFateRollTable, evaluateFateRoll
} from "../module/apps/chargen/constants.mjs";
import { filterRemovedTraits } from "../module/sheets/character/creation/race-legion.mjs";
import { effectiveNimble, isAeldariNimblePreservingArmor } from "../module/helpers/physiology.mjs";
import { POWER_SYSTEM_ARMOR_TYPES, getInstalledArmorMods } from "../module/combat/armor-mods.mjs";
import { isDrukhariItem } from "../module/constants/quality.mjs";
import { armorTrainingFits } from "../module/data/derived/character/predicates.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { enforceRaceStatLocks } from "../module/documents/actor.mjs";
import { initiativeDiceFormula } from "../module/combat/initiative.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reaction-tracker.mjs";
import { calcMaxAP } from "../module/combat/auto-combat.mjs";
import { calcStormMultiplier } from "../module/combat/attack/hit-roll.mjs";
import { evaluateDistortionShield } from "../module/combat/damage.mjs";
import {
  computeMonofilamentHit, evaluateVibroKnockback, evaluateVibroVehicleBlast,
  DISTORTION_TABLE_INFANTRY, DISTORTION_TABLE_VEHICLE, distortionTableResult
} from "../module/hooks/weapon-prop-effects.mjs";
import { infamyRowCost, powerOfSoulsGain, DEAD_MIGHT_ABILITIES } from "../module/apps/infamy-points.mjs";
import { computeDrukhariPainSoak } from "../module/hooks/soul-burn.mjs";
import { evaluateExoditeBeastMinions } from "../module/automation/apps/minion-manager.mjs";
import {
  parseEliteBaseXp, eliteRaceMatch, exoditeIgnoresPathReq, calcEliteXpCost, countEscalatingElites
} from "../module/helpers/elites.mjs";
import {
  specialTalentCostXP, psychicPowerCostXP, crystalMindInsanity, hasCrystalMind,
  applyRacialAffinity
} from "../module/constants/advancement.mjs";

test("v0.5.6 Chargen & Races: Point-Buy, Characteristic Shift, Grayman, Half-Eldar, Harlequin, Wrack, Mandrake, Sslyth", () => {
  // Point-Buy non-linear pricing (DoomBC Core p.4)
  assert.equal(pointBuyCost(2), 2);
  assert.equal(pointBuyCost(18), 18);
  assert.equal(pointBuyCost(19), 20);
  assert.equal(pointBuyCost(20), 23);
  assert.equal(pointBuyBudget(RACES.azuriane, null), 107);
  assert.equal(pointBuyBudget(RACES.harlequin, null), 110);
  assert.equal(pointBuyBudget(RACES.human, null), 111);
  assert.equal(pointBuyBudget(RACES.drukhari, SUBRACE_DATA.truebornDrukhari), 111);
  assert.equal(pointBuyBudget(RACES.halfEldar, SUBRACE_DATA.grayman), 107);
  assert.equal(charShiftBudget(RACES.azuriane, null), 1);
  assert.equal(charShiftBudget(RACES.halfEldar, null), 2);
  assert.equal(charShiftBudget(RACES.halfEldar, SUBRACE_DATA.grayman), 1);

  const shifted = applyCharShifts([{ from: "s", to: "ag" }, { from: "cor", to: "ws" }], 2);
  assert.equal(shifted.s, -5);
  assert.equal(shifted.ag, 5);
  assert.equal(shifted.cor ?? 0, 0);

  // Races & subraces
  assert.ok(AELDARI_RACES.includes("drukhari"));
  assert.deepEqual([...ANCIENT_MASTERY_RACES].sort(), ["azuriane", "exodite", "harlequin", "ynnari"]);
  assert.equal(RACES.halfEldar.bonusRolls, 3);
  const gmSub = SUBRACE_DATA.grayman;
  assert.equal(gmSub.bonusPoints, 7);
  assert.equal(gmSub.charShift, 1);
  assert.equal(gmSub.isPsyker, true);
  assert.equal(gmSub.psyClass, "bound");
  assert.deepEqual(gmSub.innatePowers, ["Blur", "Compel", "Deja Vu", "Invisibility"]);
  const filteredTraits = filterRemovedTraits(RACES.halfEldar.traits, gmSub);
  assert.equal(filteredTraits.some(t => /Cresldarten|Ishnivelehar|Speak Not/i.test(t.name)), false);

  assert.ok(RACES.harlequin.talents.some(t => /Bastion of Iron Will/i.test(t)));
  assert.ok(RACES.harlequin.traits.some(t => /Nimble/i.test(t.name)));
  assert.equal(SUBRACE_DATA.wrack.traits.find(t => /Machine/i.test(t.name))?.effects?.armourAll, 2);
  assert.equal(SUBRACE_DATA.mandrake.traits.find(t => /Daemonic/i.test(t.name))?.effects?.charBonusValue, 3);

  // Sslyth alignment bypass & Fate roll
  assert.equal(isNoAlignRace("sslyth"), true);
  const tbl = parseFateRollTable(RACES.sslyth.fateRoll);
  assert.equal(tbl.entries.length, 2);
  assert.equal(evaluateFateRoll(RACES.sslyth.fateRoll, 3), 1);
  assert.equal(evaluateFateRoll(RACES.sslyth.fateRoll, 8), 2);
});

test("v0.5.6 Base Archetypes, Paths of Asuryan & Haemonculus Stage 1", () => {
  // Base archetypes fixes
  assert.match(ARCHETYPES.drFreebooter.skills, /Tech-Use\+10 или Medicae\+10/i);
  assert.doesNotMatch(ARCHETYPES.drFreebooter.skills, /Dodge\+10/i);
  assert.match(ARCHETYPES.exDragonPrince.gear, /Aspect Armor/i);
  assert.match(ARCHETYPES.exHunter.trait.benefit, /1 ОД/);
  assert.deepEqual(ARCHETYPES.aelAeldarii.freeTalentPool, { t1: 7, t2: 3, t3: 1, noBoldUntilXp: 2500 });
  assert.deepEqual(ARCHETYPES.drOutcast.freeTalentPool, { t1: 7, t2: 2, t3: 1 });
  assert.deepEqual(ARCHETYPES.exExile.freeTalentPool, { t1: 12, t2: 3, t3: 1 });
  assert.equal(ARCHETYPES.exArtisan.upgradeRacialTrades, true);

  // Paths: 16 Warrior Aspects (10 Major + 6 Minor), XP-scaled steps, Warlock (no Spiritseer copy-paste), Damnation, Reopen Lost
  const reqWarrior = requiredPathKeys(ARCHETYPES.aelIrikiar);
  assert.equal(reqWarrior.length, 16, `Expected 16 Warrior Aspects (10 Major + 6 Minor), got ${reqWarrior.length}`);
  assert.equal(bonusPathStepsForXp(0), 0);
  assert.equal(bonusPathStepsForXp(3000), 1);
  assert.equal(bonusPathStepsForXp(6000), 2);
  assert.equal(bonusPathStepsForXp(12000), 3);
  assert.equal(bonusPathStepsForXp(20000), 4);
  assert.equal(bonusPathStepsForXp(25000), 5);
  assert.equal(bonusPathStepsForXp(30000), 6);
  assert.equal(startingPathStepsForXp(12000), 7);

  assert.match(AZURIANE_PATHS.warlock.grades.next.desc, /Secrets of the Seer/i);
  assert.doesNotMatch(AZURIANE_PATHS.warlock.grades.next.desc, /Fanatic/i);
  assert.match(AZURIANE_PATHS.warlock.grades.master.desc, /Sanctified/i);
  assert.match(AZURIANE_PATHS.chronicler.grades.lost.desc, /Mastery/i);
  assert.doesNotMatch(AZURIANE_PATHS.chronicler.grades.lost.desc, /Fast Learner/i);
  assert.match(AZURIANE_PATHS.artisan.grades.next.desc, /Безумия/i);
  assert.ok(PATH_BOOK.cultivator.forbidden.some(f => f.skill === "commerce"));
  assert.equal(computePathPassives([{ key: "damnation", grade: "master" }], { pure: true }).corLimit, 25);
  assert.equal(computePathPassives([{ key: "damnation", grade: "lost" }], { pure: false }).corLimit, 50);
  const damnSt = pathSkillStatus({ paths: [{ key: "damnation", grade: "novice", active: true }] }, { skill: "dodge" });
  assert.equal(damnSt.friendly, true);
  assert.equal(damnSt.forbidden, true);
  assert.equal(lostChanceThreshold("novice", { reopened: false }), 100);
  assert.equal(lostChanceThreshold("novice", { reopened: true }), 99);
  assert.equal(lostChanceThreshold("master", { closedCount: 1 }), 91);

  // Path gifts regex fixes
  const fsGifts = gradeFacts(AZURIANE_PATHS.farseer.grades.novice.desc);
  assert.ok(fsGifts.skills.length >= 3, `Farseer novice should parse all 3 Forbidden Lore specs, got ${fsGifts.skills.length}`);
  const bnGifts = gradeFacts(AZURIANE_PATHS.banshee.grades.novice.desc);
  assert.ok(bnGifts.talents.some(t => /Cleave/i.test(t)), "Banshee novice should parse Cleave");
  const awGifts = gradeFacts(AZURIANE_PATHS.awakening.grades.master.desc);
  assert.ok(awGifts.grantTraits.some(t => /Dark Sight/i.test(t)) && awGifts.grantTraits.some(t => /Unnatural Senses/i.test(t)));

  // Haemonculus Stage 1
  const stage1 = HAEM_STAGES.find(s => s.stage === 1);
  assert.equal(stage1.grants.unnaturalI, 2);
  assert.equal(stage1.grants.fear, 1);
});

test("v0.5.6 Weapons, Armor, Fields, Weapon Properties, Mods & Ammo", () => {
  const byName = (arr, n) => arr.find(x => x.name === n);
  const propOf = (w, k) => w.system.weaponProps.find(p => p.key === k);

  // P0 parseProps fixes: parenthesis-aware '+' & comma two-arg ratings
  const deathSpinner = byName(AELDARI_WEAPONS, "Смертопряд");
  assert.ok(propOf(deathSpinner, "monofilament")?.rating === 3);
  assert.ok(propOf(deathSpinner, "linger") && propOf(deathSpinner, "spray") && propOf(deathSpinner, "tearing") && propOf(deathSpinner, "reliable"));
  const empLauncher = byName(AELDARI_WEAPONS, "ЭМИ Ракетница");
  assert.ok(propOf(empLauncher, "haywire")?.rating === 20);
  assert.ok(propOf(empLauncher, "imprecise") && propOf(empLauncher, "veryReliable"));
  const footbond = byName(AELDARI_WEAPONS, "Граната Ногопут");
  assert.equal(propOf(footbond, "concussive")?.rating, 1);
  assert.equal(propOf(footbond, "haywire")?.rating, 3);
  assert.equal(propOf(footbond, "linger")?.rating, 3);
  assert.equal(footbond.system.weaponProps.filter(p => p.key === "grav").length, 1);
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Деструктор"), "toxic")?.rating, 7);
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Губительная Волна / Doomwave"), "corrosive")?.rating, 3);

  // New & fixed weapons + multi-profiles
  assert.ok(byName(AELDARI_WEAPONS, "Лук Курноуса (Экзодиты) / Kurnous Bow (Exodite)"));
  assert.ok(byName(AELDARI_WEAPONS, "Глазная Вспышка / Eyeburst"));
  assert.ok(byName(AELDARI_WEAPONS, "Эмпатия / Empathy"));
  assert.ok(byName(AELDARI_WEAPONS, "Кома / Coma"));
  assert.ok(byName(AELDARI_WEAPONS, "Haywire Charge / ЭМИ Заряд"));
  assert.ok(byName(AELDARI_WEAPONS, "Агонатор"));
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Ракета: Звёздный Рой"), "devastating")?.rating, 1);
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Ракета: Вибро"), "devastating")?.rating, 2);
  assert.ok(byName(AELDARI_WEAPONS, "Копьё Рыцаря Экзодита / Spear of the Exodite Knight"));
  assert.equal(byName(AELDARI_WEAPONS, "Ветряная Глефа").system.damage, "1d10+9");
  assert.ok(byName(AELDARI_WEAPONS, "Ветряная Глефа").system.profiles.length >= 1);
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Граната Смеха Арлекина"), "blast")?.rating, 8);
  assert.equal(propOf(byName(AELDARI_WEAPONS, "Граната Смеха Арлекина"), "hallucinogenic")?.rating, 5);
  assert.ok(propOf(byName(AELDARI_WEAPONS, "Фузионный Пистолет"), "flame"));
  assert.ok(propOf(byName(AELDARI_WEAPONS, "Психокостяной Лук"), "eldarAccurate"));
  assert.ok(propOf(byName(AELDARI_WEAPONS, "Психокостяной Лук"), "draw"));
  assert.ok(WEAPON_PROPERTIES.draw && WEAPON_PROPERTIES.compact);
  assert.equal(WEAPON_PROPERTIES.distortion.auto.targetEffect.testPerRating, -10);

  // Armor & Fields
  assert.equal(AELDARI_ARMOR.filter(a => /aeldari/.test(a.system.book || "") && a.system.armorType === "power").length, 0);
  const phoenix = byName(AELDARI_ARMOR, "Фениксийские Латы");
  assert.equal(phoenix.system.book, "aeldari");
  assert.equal(phoenix.system.weight, 20);
  assert.equal(phoenix.system.woundsBonus, 20);
  assert.equal(phoenix.system.wpBonus, 0);
  assert.equal(phoenix.system.strengthBonus, 10);
  assert.ok(byName(AELDARI_ARMOR, "Униформа Шута Смерти / Death Jester Uniform"));
  const incubi = byName(AELDARI_ARMOR, "Латы Инкуба");
  assert.equal(incubi.system.maxAgility, 60);
  assert.equal(incubi.system.woundsBonus, 10);
  assert.equal(incubi.system.wpBonus, 0);
  assert.equal(incubi.system.propRatings.protective, 9);
  assert.ok(ARMOR_FIELD_SUITS.some(s => /Пиявочные Латы|Leechbite/i.test(s.match?.source || s.name || "")));
  assert.ok(ARMOR_FIELD_SUITS.some(s => /Броня Страданий|Misery/i.test(s.match?.source || s.name || "")));
  assert.equal(ELDAR_SHIELDS.find(s => s.key === "shimmershield")?.apBonus, 3);
  assert.equal(ELDAR_SHIELDS.find(s => s.key === "forceshield")?.apBonus, 3);

  // Mods & Ammo
  assert.ok(WEAPON_MODS_LIBRARY.some(m => /Гравитационный Противовес.*Ближний бой/i.test(m.name)));
  const aelArmorMods = ARMOR_MODS_LIBRARY.filter(m => m.system?.book === "aeldari");
  assert.equal(aelArmorMods.length, 10);
  assert.ok(aelArmorMods.every(m => m.system.effects && Object.keys(m.system.effects).length > 0));
  assert.equal(byName(AMMO_LIBRARY, "Солнечная Вспышка").system.availability, 2);
  assert.equal(byName(AMMO_LIBRARY, "Базовые Ядокристаллы").system.availability, -1);
  assert.ok(byName(AMMO_LIBRARY, "Психокостяные кристаллы") && byName(AMMO_LIBRARY, "Темносветовое топливо"));
});

test("v0.5.6 Talents, Psychic Powers, Gear, Chemistry, Implants, Beasts & Vehicle Weapons", () => {
  assert.ok(TALENT_LIBRARY.some(t => /Understanding the Rune/i.test(t.name)));
  assert.ok(TALENT_LIBRARY.some(t => /Acupuncture \/ Иглоукалывание/i.test(t.name)));
  const echo = TALENT_LIBRARY.find(t => /Echo of Fate/i.test(t.name));
  assert.equal(echo.system.tier, 3);
  assert.equal(echo.system.alwaysHostile, true);
  assert.equal(TALENT_LIBRARY.filter(t => /Echo of Fate/i.test(t.name)).length, 1);
  assert.equal(TALENT_LIBRARY.some(t => /Senseless Attempts|Divine Comedian|The Doomed Actor/i.test(t.name)), false);
  assert.ok(TALENT_MECH["Eldanesh Technique"] && TALENT_MECH["Eldar Agility"] && TALENT_MECH["Cruel Desire"]);

  const shieldNat = PSYCHIC_POWERS_LIBRARY.find(p => /Shield of Nature/i.test(p.name));
  assert.equal(shieldNat.system.opposed.char, "");
  const emptyOrd = PSYCHIC_POWERS_LIBRARY.find(p => /Empty Order/i.test(p.name));
  assert.equal(emptyOrd.system.opposed.mod, -30);
  const glamour = PSYCHIC_POWERS_LIBRARY.find(p => /Glamour of the Glade/i.test(p.name));
  assert.equal(glamour.system.sustainAction, "free");
  assert.equal(PSYCHIC_POWERS_LIBRARY.find(p => /Addorelehorn/i.test(p.name)).system.action, "extended");
  assert.doesNotMatch(PSY_PATHS.runeFate.note, /Снижает цену действия/i);

  assert.equal(GEAR_LIBRARY.find(g => /Helm of Spite/i.test(g.name)).system.availability, 3);
  assert.equal(GEAR_LIBRARY.find(g => /Shadow Field/i.test(g.name)).system.availability, 4);
  assert.equal(GEAR_LIBRARY.find(g => /Soulglass/i.test(g.name)).system.availability, 0);
  assert.equal(GEAR_LIBRARY.find(g => /Chemical Reagents/i.test(g.name)).system.availability, 0);
  assert.ok(GEAR_LIBRARY.some(g => /Geirgilath/i.test(g.name)));
  assert.ok(GEAR_LIBRARY.some(g => /Sensor Spike/i.test(g.name)));
  assert.ok(GEAR_LIBRARY.some(g => /Nexolith/i.test(g.name)));

  for (const chem of [/Suinsaim/i, /Crystal Poison/i, /Boniokar/i, /Knightsbane/i, /Drukhari Detox/i]) {
    assert.ok(CHEMISTRY_LIBRARY.some(c => chem.test(c.name)), `Missing chemistry item matching ${chem}`);
  }
  assert.equal(IMPLANT_LIBRARY.filter(i => /Психокостяная Бионическая|Психокостяные Бионические/i.test(i.name)).length, 3);

  const dragon = BESTIARY_LIBRARY.find(b => b.name === "Дракон (Зверь Экзодитов)");
  assert.ok(dragon && dragon.system.wounds.max === 150 && dragon.system.size === 5);
  const phoenix = BESTIARY_LIBRARY.find(b => b.name === "Феникс");
  assert.equal(phoenix.system.isPsyker, true);
  assert.equal(phoenix.system.psyker.baseRating, 8);
  assert.equal(BESTIARY_LIBRARY.find(b => b.name === "Бритвокрыл").system.size, 0);

  const dualVW = VEHICLE_WEAPONS.filter(w => w.system?.book === "aeldari-tech" && w.system?.offProfile?.name);
  assert.ok(dualVW.length >= 7, `Expected >= 7 dual-mode Aeldari vehicle weapons with offProfile, got ${dualVW.length}`);
});

test("v0.5.6 Core Runtime Mechanics: Nimble, Initiative, Reactions, AP, Movement, Locks, Combat Props, Infamy, Minions, Elites & Crystal Mind", () => {
  // Nimble preserved in Eldar armor
  const eldArmor = { type: "armor", name: "Броня Стража", system: { equipped: true, armorType: "power", book: "aeldari" } };
  assert.equal(isAeldariNimblePreservingArmor(eldArmor), true);
  const eldarActor = {
    type: "character",
    system: {
      race: "azuriane",
      characteristics: { ws: { base: 40 }, bs: { base: 40 }, s: { base: 30 }, t: { base: 30 }, ag: { base: 45 }, int: { base: 40 }, per: { base: 40 }, wp: { base: 40 }, fel: { base: 35 } },
      wounds: { value: 12, max: 12 }, corruption: { value: 0 }, insanity: { value: 0 }, fate: { value: 1, max: 1, base: 1 },
      psyker: { baseRating: 3, sustain: 5, rating: 3 }, isPsyker: true
    },
    items: [
      eldArmor,
      { type: "trait", name: "Nimble / Проворный", system: { rating: 10, hasRating: true } },
      { type: "psychicPower", name: "Guide / Наставление", system: { isSustained: true, sustainCost: 5, rating: 5 } }
    ]
  };
  assert.equal(effectiveNimble(eldarActor).value, 10);
  prepareCharacterData(eldarActor);
  assert.equal(eldarActor.system.psyker.currentRating, -2, "Ancient Mastery allows negative тPR sustain");
  assert.equal(eldarActor.system.psyker.negativeSustain, true);

  // Harlequin movement, Myriad Masks, AP, Reactions & Cor=0 lock
  const hqActor = {
    type: "character",
    system: {
      race: "harlequin", harlequinRoleMask: "light",
      characteristics: { ws: { base: 45 }, bs: { base: 40 }, s: { base: 35 }, t: { base: 35 }, ag: { base: 50 }, int: { base: 40 }, per: { base: 45 }, wp: { base: 45 }, fel: { base: 40 } },
      wounds: { value: 14, max: 14 }, corruption: { value: 5 }, insanity: { value: 0 }, fate: { value: 1, max: 1, base: 1 }
    },
    items: [
      { type: "talent", name: "Eldar Agility / Эльдарская Ловкость", system: { rating: 2 } },
      { type: "talent", name: "Lightning Reflexes / Молниеносные Рефлексы", system: {} }
    ]
  };
  prepareCharacterData(hqActor);
  assert.equal(hqActor.system.corruption.value, 0, "Will of Cegorach locks Harlequin Corruption to 0");
  assert.equal(hqActor.system.movement.halfMove, 12); // (AgB 5 + Light Mask 1) * 2
  assert.equal(hqActor.system.movement.move, 24);
  assert.equal(hqActor.system.movement.charge, 48);
  assert.equal(hqActor.system.movement.run, 84);
  assert.equal(initiativeDiceFormula(hqActor), "4d10kh");
  assert.equal(calcDetailedReactions(hqActor).base, 3);
  assert.equal(eldarAgilityBonus({ items: [
    { type: "talent", name: "Eldar Agility / Эльдарская Ловкость", system: {} },
    { type: "talent", name: "Eldar Agility / Эльдарская Ловкость", system: {} }
  ] }).ap, 2);
  assert.equal(calcMaxAP(hqActor), 5); // 2 base + 1 Harlequin + 2 Eldar Agility

  const hqChanged = { system: { corruption: { value: 10 } } };
  enforceRaceStatLocks(hqActor, hqChanged);
  assert.equal(hqChanged.system.corruption.value, 0);

  // Drukhari Wrack Machine+Natural stacking, Ins=0 lock, Pain Soak, Infamy row cost, Cruel Desire
  const wrackActor = {
    type: "character",
    system: {
      race: "drukhari", subrace: "wrack",
      characteristics: { ws: { base: 35 }, bs: { base: 35 }, s: { base: 35 }, t: { base: 40 }, ag: { base: 40 }, int: { base: 40 }, per: { base: 40 }, wp: { base: 40 }, fel: { base: 30 } },
      wounds: { value: 14, max: 14 }, corruption: { value: 45 }, insanity: { value: 12 }, fate: { value: 4, max: 6, base: 6 }
    },
    items: [
      { type: "trait", name: "Natural Armour (3)", system: { rating: 3, effects: { naturalArmour: 3 } } },
      { type: "trait", name: "Machine (2)", system: { rating: 2, effects: { armourAll: 2, machine: 2 } } },
      { type: "trait", name: "Wrack's Body / Тело Развалины", system: { effects: { stacksNaturalArmourWithMachine: true } } },
      { type: "talent", name: "Cruel Desire / Жестокое Желание", system: {} }
    ]
  };
  prepareCharacterData(wrackActor);
  assert.equal(wrackActor.system.insanity.value, 0, "Druchiiten locks Drukhari Insanity to 0");
  assert.equal(wrackActor.system.absorption.body, 9, "Wrack stacks Machine(2) + Natural Armour(3) + T.b(4) = 9");
  assert.equal(cruelDesireReactions(wrackActor), 1);
  assert.equal(calcDetailedReactions(wrackActor).painOnly, 1);
  assert.equal(infamyRowCost(0), 1);
  assert.equal(infamyRowCost(20), 2);
  assert.equal(infamyRowCost(45), 3);
  assert.equal(infamyRowCost(60), 4);
  assert.equal(powerOfSoulsGain(true), 1);
  assert.ok(DEAD_MIGHT_ABILITIES.some(a => a.key === "init") && DEAD_MIGHT_ABILITIES.some(a => a.key === "empower") && DEAD_MIGHT_ABILITIES.some(a => a.key === "success"));
  const soak = computeDrukhariPainSoak(wrackActor, 10);
  assert.equal(soak.painSpent, 4);
  assert.equal(soak.remainingDamage, 0);

  // Exodite 120 Insanity threshold & Beast Minions
  const exoActor = {
    type: "character",
    system: {
      race: "exodite",
      characteristics: { ws: { base: 35 }, bs: { base: 35 }, s: { base: 35 }, t: { base: 35 }, ag: { base: 40 }, int: { base: 35 }, per: { base: 40 }, wp: { base: 40 }, fel: { base: 35 } },
      wounds: { value: 12, max: 12 }, corruption: { value: 0 }, insanity: { value: 0 }, fate: { value: 1, max: 1, base: 1 }
    },
    items: []
  };
  prepareCharacterData(exoActor);
  assert.equal(exoActor.system.insanity.limit, 120);
  const exoMinions = evaluateExoditeBeastMinions(exoActor, [], []);
  assert.equal(exoMinions.extraBeastSlots, 8); // P.b 4 * 2
  assert.equal(exoMinions.maxTrainableBeasts, 12); // P.b 4 * 3
  assert.equal(exoMinions.ignoresInfamyReq, true);

  // Combat property formulas: Splinter single-shot Storm, Monofilament, Vibro, Distortion
  assert.equal(calcStormMultiplier({ storm: true, stormRating: 3 }, { weaponType: "splinter" }, "single"), 3);
  assert.equal(calcStormMultiplier({ storm: true, stormRating: 3 }, { weaponType: "shuriken" }, "single"), 1);
  assert.deepEqual(computeMonofilamentHit(3, 2), { damage: 11, damageType: "rending", pen: 3, cripplingRating: 3, extremeCritBonus: 2 });
  assert.equal(evaluateVibroKnockback(2, false, 4).prone, false);
  assert.equal(evaluateVibroKnockback(2, false, 5).prone, true);
  assert.equal(WEAPON_PROPERTIES.vibro.auto.targetEffect.damageType, "blast");
  assert.equal(evaluateVibroVehicleBlast(2, false, 8).critCount, 6);
  assert.equal(evaluateVibroVehicleBlast(2, false, 8).testMod, -20);
  assert.equal(DISTORTION_TABLE_INFANTRY.length, 8);
  assert.equal(DISTORTION_TABLE_VEHICLE.length, 8);
  assert.ok(distortionTableResult(100, { isVehicle: false }).text.length > 0);
  assert.equal(evaluateDistortionShield({ name: "Refractor", shieldType: "dome", quality: "common", rating: 30 }, 2).exempt, false);
  const sfEval = evaluateDistortionShield({ name: "Shadow Field / Теневое Поле", shieldType: "dome", quality: "common", rating: 60 }, 2);
  assert.equal(sfEval.exempt, true);
  assert.equal(sfEval.effectiveRating, 50);

  // Elites & Advancement & Crystal Mind
  const haem = ELITE_ARCHETYPES.find(e => e.name === "Гемункул");
  assert.equal(parseEliteBaseXp(haem), 3000);
  assert.equal(calcEliteXpCost(haem, wrackActor), 1500);
  assert.equal(ELITE_ARCHETYPES.some(e => e.name === "Дистаур (Мим)"), false);
  assert.ok(ELITE_ARCHETYPES.some(e => e.name === "Атхистаур (Мимик)"));
  const ynnariActor = { system: { race: "ynnari", ynnariPast: "exodite" } };
  assert.equal(eliteRaceMatch(haem, ynnariActor), true, "Ynnari can take any Eldar-branch elite");
  assert.equal(eliteRaceMatch(ELITE_ARCHETYPES.find(e => e.name === "Суккуб"), { system: { race: "human" } }), false);
  const farseerElite = ELITE_ARCHETYPES.find(e => e.name === "Высший Провидец");
  assert.equal(farseerElite.traits.length, 2);
  assert.equal(exoditeIgnoresPathReq(exoActor, farseerElite), true);
  assert.equal(countEscalatingElites({ system: { eliteArchetypes: [{ name: "Сибарит" }] } }), 0);

  assert.equal(specialTalentCostXP(eldarActor, "Understanding the Rune / Понимание Руны"), 100);
  assert.equal(specialTalentCostXP({ ...eldarActor, system: { ...eldarActor.system, paths: [{ key: "warlock", grade: "novice" }] } }, "Understanding the Rune / Понимание Руны"), 50);
  assert.equal(psychicPowerCostXP({ system: { race: "human" } }, 400, "farseer"), 800);
  assert.equal(psychicPowerCostXP(eldarActor, 400, "farseer"), 400);
  assert.equal(hasCrystalMind(eldarActor), true);
  assert.equal(hasCrystalMind(wrackActor), false);
  assert.equal(crystalMindInsanity("talent", 2), 3);
  assert.equal(crystalMindInsanity("skill", 5), 5);
  assert.equal(applyRacialAffinity("neutral", eldarActor, "talent", ["Скорость"]), "ally");
});

test("Aspect, Drukhari & Exodite armor W bonus adds to Wounds max (never Willpower), incl. T.b formula & legacy wpBonus fallback", () => {
  const byName = (arr, nm) => arr.find(x => x.name === nm);
  // Ни у одной брони в AELDARI_ARMOR не должно остаться ненулевого wpBonus
  assert.equal(AELDARI_ARMOR.filter(a => Number(a.system?.wpBonus) > 0).length, 0);

  const expectedWounds = [
    ["Броня Варп-Паука", 5],
    ["Броня Жалящего Скорпиона", 5],
    ["Броня Огненного Дракона", 10],
    ["Броня Сияющего Копья", 10],
    ["Броня Тёмного Жнеца", 10],
    ["Броня Теневого Фантома", 5],
    ["Броня Экзарха", 5],
    ["Броня Горху", 15],
    ["Фениксийские Латы", 20],
    ["Затвердевшая Кожа", 5],
    ["Психокостяной Тканый Костюм", 5],
    ["Латы Инкуба", 10],
    ["Броня Ослепляющего Когтя", 5],
    ["Пиявочные Латы", 5],
    ["Клинковый Доспех Инкуба", 10],
    ["Ячеистая Чешуйчатая Броня", 10]
  ];
  for (const [nm, wb] of expectedWounds) {
    const arm = byName(AELDARI_ARMOR, nm);
    assert.ok(arm, `Missing armor ${nm}`);
    assert.equal(arm.system.woundsBonus, wb, `${nm} must grant +${wb} Wounds`);
    assert.equal(arm.system.wpBonus, 0, `${nm} must not grant Willpower`);
  }
  const ebonTalon = byName(AELDARI_ARMOR, "Броня Черного Когтя");
  assert.equal(ebonTalon.system.woundsFormula, "T.b");

  const makeAeldariTestActor = (armorItem) => {
    const baseChars = () => ({
      ws: { base: 40, advance: 0 }, bs: { base: 40, advance: 0 },
      s:  { base: 30, advance: 0 }, t:  { base: 44, advance: 0 },
      ag: { base: 45, advance: 0 }, int: { base: 35, advance: 0 },
      per: { base: 35, advance: 0 }, wp: { base: 36, advance: 0 },
      fel: { base: 30, advance: 0 }, inf: { base: 20, advance: 0 }
    });
    const sys = {
      race: "azuriane",
      characteristics: baseChars(),
      wounds: { value: 12, max: 12, critical: 0 },
      fatigue: { value: 0, max: 0 },
      fate: { value: 1, max: 1, base: 1 },
      skills: {}, groupSkills: {}
    };
    return {
      type: "character",
      name: "Аспектный Воин",
      system: sys,
      _source: { system: { wounds: { max: 12 } } },
      items: armorItem ? [armorItem] : []
    };
  };

  // 1. Фениксийские Латы: +20 к Ранам, +10 к Силе, 0 к Силе Воли
  const phoenixTemplate = byName(AELDARI_ARMOR, "Фениксийские Латы");
  const actor1 = makeAeldariTestActor({
    id: "a1", type: "armor", name: phoenixTemplate.name,
    system: { ...phoenixTemplate.system, equipped: true }
  });
  prepareCharacterData(actor1);
  assert.equal(actor1.system.wounds.max, 32);
  assert.equal(actor1.system.armorWoundsBonus, 20);
  assert.equal(actor1.system.characteristics.wp.total, 36);
  assert.equal(actor1.system.characteristics.s.total, 40);

  // 2. Броня Черного Когтя: формула +T.b (при T=44 → T.b=4 → 12+4=16 Ран), Сила Воли не тронута
  const actor2 = makeAeldariTestActor({
    id: "a2", type: "armor", name: ebonTalon.name,
    system: { ...ebonTalon.system, equipped: true }
  });
  prepareCharacterData(actor2);
  assert.equal(actor2.system.wounds.max, 16);
  assert.equal(actor2.system.armorWoundsBonus, 4);
  assert.equal(actor2.system.characteristics.wp.total, 36);

  // 3. Обратная совместимость со старыми мирами до world-sync (legacy wpBonus: 10, woundsBonus: 0)
  const actor3 = makeAeldariTestActor({
    id: "a3", type: "armor", name: "Броня Огненного Дракона (legacy)",
    system: { armorType: "aspect", head: 7, body: 8, leftArm: 7, rightArm: 7, leftLeg: 7, rightLeg: 7, wpBonus: 10, woundsBonus: 0, equipped: true }
  });
  prepareCharacterData(actor3);
  assert.equal(actor3.system.wounds.max, 22);
  assert.equal(actor3.system.armorWoundsBonus, 10);
  assert.equal(actor3.system.characteristics.wp.total, 36);

  // 4. Снятие брони убирает бонус Ран
  actor1.items[0].system.equipped = false;
  prepareCharacterData(actor1);
  assert.equal(actor1.system.wounds.max, 12);
  assert.equal(actor1.system.armorWoundsBonus, 0);
});

test("Drukhari armorType ('drukhari') & Incubus armor (built-in deflector shield 1–20/–)", () => {
  const byName = (arr, nm) => arr.find(x => x.name === nm);

  // 1. Латы Инкуба несут неперегружаемый Щит-Дефлектор 1–20/– (книга); генератора режимов поля у них нет
  const incubusPlate = byName(AELDARI_ARMOR, "Латы Инкуба");
  assert.ok(incubusPlate);
  assert.equal(incubusPlate.system.armorType, "drukhari");
  assert.match(`${incubusPlate.system.special || ""} ${incubusPlate.system.description || ""}`, /Щит-Дефлектор 1–20\/–/);
  assert.equal(ARMOR_FIELD_SUITS.some(s => s.match?.test("Латы Инкуба")), false);

  for (const npcName of ["Инкуб", "Клэйвекс"]) {
    const npc = BESTIARY_LIBRARY.find(b => b.name === npcName);
    assert.ok(npc, `Bestiary entry ${npcName} must exist`);
    assert.match(npc.system?.notes || "", /дефлектор/i, `${npcName} notes must mention the deflector shield`);
  }

  // 2. Все 11 друкхарских доспехов имеют тип armorType: "drukhari"
  const expectedDrukhariType = [
    "Ксеноячеистая Броня", "Кабалитская Броня", "Ведьмин Костюм", "Затвердевшая Кожа",
    "Психокостяной Тканый Костюм", "Призрачная Броня", "Латы Инкуба",
    "Пиявочные Латы", "Броня Страданий", "Боевой Костюм Инкуба", "Клинковый Доспех Инкуба"
  ];
  for (const nm of expectedDrukhariType) {
    const arm = byName(AELDARI_ARMOR, nm);
    assert.ok(arm, `Missing Drukhari armor ${nm}`);
    assert.equal(arm.system.armorType, "drukhari", `${nm} must have armorType === "drukhari"`);
  }

  // 3. Считается Силовой для систем/модов и Ячеистой для остальных правил (Nimble, вес, качество, Armour Training)
  assert.equal(POWER_SYSTEM_ARMOR_TYPES.has("drukhari"), true);
  const customDruArmor = {
    id: "da1", name: "Доспех Кабала", type: "armor",
    system: {
      armorType: "drukhari", equipped: true, weight: 5,
      head: 4, body: 5, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4,
      properties: ["sealed", "void"]
    }
  };
  const paSysMod = {
    id: "ps1", name: "Авточувства", type: "armorMod",
    system: { category: "powerSystem", installedOn: "da1", activatable: false, active: true }
  };
  const fakeActor = {
    type: "character", name: "Кабалит",
    system: {
      race: "drukhari",
      characteristics: {
        ws: { base: 40, advance: 0 }, bs: { base: 40, advance: 0 },
        s: { base: 30, advance: 0 }, t: { base: 35, advance: 0 },
        ag: { base: 50, advance: 0 }, int: { base: 35, advance: 0 },
        per: { base: 40, advance: 0 }, wp: { base: 35, advance: 0 },
        fel: { base: 30, advance: 0 }, inf: { base: 20, advance: 0 }
      },
      wounds: { value: 12, max: 12, critical: 0 },
      fatigue: { value: 0, max: 0 },
      fate: { value: 0, max: 0, base: 0 },
      skills: {}, groupSkills: {}
    },
    _source: { system: { wounds: { max: 12 } } },
    items: [customDruArmor, paSysMod]
  };
  assert.equal(getInstalledArmorMods(fakeActor, customDruArmor).length, 1, "Drukhari armor must accept powerSystem mods");
  assert.equal(isAeldariNimblePreservingArmor(customDruArmor), true, "Drukhari armor must preserve Nimble");
  assert.equal(isDrukhariItem(customDruArmor), true, "armorType === 'drukhari' must use Drukhari quality table");
  assert.equal(armorTrainingFits("armour training (drukhari)", customDruArmor.system, false), true);
  assert.equal(armorTrainingFits("armour training (mesh)", customDruArmor.system, false), true);

  prepareCharacterData(fakeActor);
  assert.equal(fakeActor.system.encumbrance.current, 5, "Drukhari armor follows Mesh weight rules (not 0 kg power armor)");
});

test("Hardened Skin (Затвердевшая Кожа / Gnarlskin) auto-AP: T.b (max 8) & Haemonculus Stage 1+ Unnatural I + 2 (max 12)", () => {
  const byName = (arr, nm) => arr.find(x => x.name === nm);
  const skinTpl = byName(AELDARI_ARMOR, "Затвердевшая Кожа");
  assert.ok(skinTpl);
  assert.equal(skinTpl.system.armorType, "drukhari");
  assert.equal(skinTpl.system.woundsBonus, 5);
  assert.equal(skinTpl.system.head, 0);
  assert.equal(isHelmetCapableArmor({ id: "s0", name: "Затвердевшая Кожа", type: "armor", system: { ...skinTpl.system } }), false);

  const mkDruActor = ({ t = 54, tSuper = 0, int = 50, intSuper = 0, elite = "", stage = 0, quality = "common", skinName = "Затвердевшая Кожа", helmetOff = false, extraItems = [] } = {}) => {
    const skinItem = {
      id: "hs1", name: skinName, type: "armor",
      system: { ...skinTpl.system, equipped: true, quality, helmetOff }
    };
    return {
      type: "character",
      name: "Носитель Кожи",
      system: {
        race: "drukhari",
        eliteArchetype: elite,
        eliteArchetypes: elite ? [{ name: elite, xp: 3000, order: 0 }] : [],
        haemonculus: { stage, flesh: [], warp: [] },
        characteristics: {
          ws: { base: 40, advance: 0 }, bs: { base: 40, advance: 0 },
          s:  { base: 35, advance: 0 }, t:  { base: t, advance: 0, supernatural: tSuper },
          ag: { base: 45, advance: 0 }, int: { base: int, advance: 0, supernatural: intSuper },
          per: { base: 40, advance: 0 }, wp: { base: 35, advance: 0 },
          fel: { base: 30, advance: 0 }, inf: { base: 35, advance: 0 }
        },
        wounds: { value: 12, max: 12, critical: 0 },
        fatigue: { value: 0, max: 0 },
        fate: { value: 0, max: 0, base: 0 },
        skills: {}, groupSkills: {}
      },
      _source: { system: { wounds: { max: 12 } } },
      items: [skinItem, ...extraItems]
    };
  };

  // 1. Обычный носитель (Развалина, T=54 → T.b=5): 5 AP на все 6 локаций + 5 Ран; не защищает от радиации
  const wrack = mkDruActor({ t: 54 });
  prepareCharacterData(wrack);
  for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
    assert.equal(wrack.system.absorption.armorOnly[loc], 5, `Wrack Hardened Skin ${loc} AP must equal T.b (5)`);
    assert.equal(wrack.system.absorption[loc], 10);
  }
  assert.equal(wrack.system.wounds.max, 17, "+5 W from Hardened Skin");
  assert.equal(wrack.system.hardenedSkin.mode, "toughness");
  assert.equal(wrack.system.hardenedSkin.baseAP, 5);
  assert.equal(evaluateActorRadiationReduction(wrack).reduction, 0, "Hardened Skin is not sealed armor");

  // 2. Кап обычного носителя (Гротеск, T=60 + Unnatural T 5 → T.b=11): кап 8 AP на все зоны (вкл. англ. имя Gnarlskin)
  const grotesque = mkDruActor({ t: 60, tSuper: 5, skinName: "Gnarlskin" });
  prepareCharacterData(grotesque);
  assert.equal(grotesque.system.absorption.armorOnly.head, 8);
  assert.equal(grotesque.system.absorption.armorOnly.body, 8);
  assert.equal(grotesque.system.hardenedSkin.baseAP, 8);

  // 3. Гемункул Стадии 0 (Идеал Плоти не открыт): всё ещё работает базовое T.b (макс. 8)
  const haem0 = mkDruActor({ t: 40, elite: "Гемункул", stage: 0 });
  prepareCharacterData(haem0);
  assert.equal(haem0.system.absorption.armorOnly.body, 4);
  assert.equal(haem0.system.hardenedSkin.mode, "toughness");
  assert.equal(haemState(haem0).hardenedSkinAP, 0);

  // 4. Гемункул Стадии 1 («Идеал Плоти»): Un.I = 2 + 2 = 4 → AP = 4 + 2 = 6 на все 6 локаций (даже при T.b = 3)
  const haem1 = mkDruActor({ t: 30, elite: "Гемункул", stage: 1, helmetOff: true });
  prepareCharacterData(haem1);
  for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
    assert.equal(haem1.system.absorption.armorOnly[loc], 6, `Haemonculus Stage 1 ${loc} AP must be Un.I(4)+2 = 6`);
  }
  assert.equal(haem1.system.hardenedSkin.mode, "haemonculus");
  assert.equal(haem1.system.haemActive.hardenedSkinAP, 6);
  assert.equal(haemState(haem1).hardenedSkinAP, 6);
  assert.equal(haemState(haem1).hasHardenedSkin, true);

  // 5. Гемункул Стадии 1 с дополнительным Unnatural I (+3 от сверхъестественной х-ки) + англ. имя элитки "Haemonculus":
  //    totalUnnaturalI = 4 + 3 = 7 → AP = 7 + 2 = 9, а с друкхарским Best.Q (+2 AP) → 11 AP!
  const haem1Extra = mkDruActor({ t: 30, intSuper: 3, elite: "Haemonculus", stage: 1, quality: "best" });
  assert.equal(isHaemonculus(haem1Extra), true);
  prepareCharacterData(haem1Extra);
  assert.equal(haem1Extra.system.haemActive.totalUnnaturalI, 7);
  assert.equal(haem1Extra.system.haemActive.hardenedSkinAP, 9);
  assert.equal(haem1Extra.system.absorption.armorOnly.body, 11, "9 base AP + 2 from Drukhari Best.Q");

  // 6. Гемункул Стадии 4 (Un.I = 2+2+2+3+3 = 12): Un.I + 2 = 14 → кап 12 AP на все зоны; Очки Расчёта = 12
  const haem4 = mkDruActor({ t: 30, elite: "Гемункул", stage: 4 });
  prepareCharacterData(haem4);
  assert.equal(haem4.system.haemActive.totalUnnaturalI, 12);
  assert.equal(haem4.system.haemActive.hardenedSkinAP, 12);
  assert.equal(haem4.system.haemActive.calcPointsMax, 12);
  assert.equal(haem4.system.absorption.armorOnly.head, 12);
  assert.equal(haem4.system.absorption.armorOnly.body, 12);
  assert.equal(resolveHardenedSkinAP(haem4, haem4.items[0]).baseAP, 12);
});
