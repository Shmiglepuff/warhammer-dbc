import test from "node:test";
import assert from "node:assert/strict";

import { RACES, SUBRACE_DATA, AELDARI_RACES, ANCIENT_MASTERY_RACES } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { AZURIANE_PATHS, computePathPassives } from "../module/constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../module/constants/aeldari-path-book.mjs";
import { bonusPathStepsForXp, startingPathStepsForXp, lostChanceThreshold, gradeFacts, pathSkillStatus } from "../module/constants/aeldari-path-engine.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { HAEM_STAGES } from "../module/constants/haemonculus.mjs";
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
  assert.ok(byName(AELDARI_WEAPONS, "Эмоциональный Взрыв / Emotional Explosion"));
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
  assert.equal(phoenix.system.wpBonus, 20);
  assert.equal(phoenix.system.strengthBonus, 10);
  assert.ok(byName(AELDARI_ARMOR, "Униформа Шута Смерти / Death Jester Uniform"));
  const incubi = byName(AELDARI_ARMOR, "Латы Инкуба");
  assert.equal(incubi.system.maxAgility, 60);
  assert.equal(incubi.system.wpBonus, 10);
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
  assert.equal(BESTIARY_LIBRARY.find(b => b.name === "Бритвокрыл").system.size, -1);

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
