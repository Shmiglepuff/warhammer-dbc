// tests/wave7-voidships.test.mjs
// Комплексные тесты Package P3.14 (Wave 7B — Полная автоматизация пустотных кораблей):
//  1) 80 корабельных талантов экипажа (все 76 Книги Пустоты + 4 базовых) и prepareShipData
//  2) Все 18/18 Корабельных Психотехник (VOID_PSYCHIC[0..17])
//  3) Все 29+ новых персистентных приказов мостика + таймеры Срочного ремонта и истечение
//  4) Таблицы Варп-боя (turn/move/fire), −10 DT и обход через Варп-наведение
//  5) Авто-распространение пожаров (CP −1d5 / CM −1d10, выгорание и переброс на целый отсек)
//  6) Альтернативный Абордаж через CP/CM (repelBoarders, Dark Labyrinth, crewTalents)
//  7) Строгий L1, лимит строк < 1000 (void-combat <= 975) и отсутствие кириллических \b/\w регексов.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { VOID_PSYCHIC } from "../module/constants/void-psychic.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import { SHIP_MANEUVERS, SHIP_LONG_ACTIONS } from "../module/constants/ship-combat.mjs";
import {
  VOID_CREW_TALENT_SPECS,
  matchVoidCrewTalent,
  resolveShipCrewTalents
} from "../module/constants/void-crew-talents.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { transit, routeNavigation } from "../module/helpers/void-voyage.mjs";
import {
  BRIDGE_ORDER_PERSIST_KEYS,
  persistBridgeOrderEffect,
  getActiveBridgeEffects,
  getBridgeEffect,
  consumeBridgeEffect,
  tickBridgeEffectsAtTurnStart,
  summarizeBridgeEffectModifiers
} from "../module/combat/void-bridge-orders.mjs";
import {
  VOID_PSYCHIC_SPECS,
  listVoidPsychicTechniques,
  getActiveVoidPsychicEffects,
  consumeVoidPsychicEffect,
  consumeTempVoidShields,
  manifestVoidPsychicTechnique,
  tickVoidPsychicAtTurnStart
} from "../module/combat/void-psychic-runtime.mjs";
import {
  isShipInWarpCombat,
  setShipWarpCombat,
  rollWarpCombatTable,
  tickShipFires,
  resolveBoardingCpCm
} from "../module/combat/void-warp-combat.mjs";
import {
  applyShipHullDamageToActor,
  resolveShipTurnStart
} from "../module/combat/void-combat.mjs";

function makeComp(id, name, kind, { status = "intact", damaged = false, shipProps = [], chars = null, hull = null } = {}) {
  const flags = { "warhammer-dbc": {} };
  return {
    id,
    name,
    type: "component",
    flags,
    system: {
      kind,
      status,
      damaged,
      power: 0,
      space: 0,
      sp: 0,
      shipProps,
      ...(chars ? { chars } : {}),
      ...(hull ? { hull } : {})
    },
    getFlag(ns, k) { return flags[ns]?.[k]; },
    async update(patch) {
      if ("system.status" in patch) this.system.status = patch["system.status"];
      if ("system.damaged" in patch) this.system.damaged = patch["system.damaged"];
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith("flags.warhammer-dbc.")) {
          flags["warhammer-dbc"][k.slice("flags.warhammer-dbc.".length)] = v;
        }
      }
      return this;
    }
  };
}

function makeHull(id = "h1") {
  const lunar = SHIP_COMPONENTS.find(c => c.name === "Лунный");
  assert.ok(lunar, "Лунный hull must exist");
  const sys = structuredClone(lunar.system);
  return {
    id,
    name: lunar.name,
    type: "component",
    system: sys,
    async update() { return this; }
  };
}

function makeOfficer(id, name, talents = [], { wp = 50, per = 45, int = 45, fel = 50, bs = 50, pr = 4, tradeVoidfarerRank = 0, psyniscience = 55 } = {}) {
  return {
    id,
    uuid: `Actor.${id}`,
    name,
    type: "character",
    system: {
      characteristics: {
        wp: { total: wp, bonus: Math.floor(wp / 10) },
        per: { total: per, bonus: Math.floor(per / 10) },
        int: { total: int, bonus: Math.floor(int / 10) },
        fel: { total: fel, bonus: Math.floor(fel / 10) },
        bs: { total: bs, bonus: Math.floor(bs / 10) }
      },
      psyker: { pr },
      skills: {
        psyniscience: { total: psyniscience },
        trade: { specialties: tradeVoidfarerRank ? [{ name: "Voidfarer", rank: tradeVoidfarerRank }] : [] }
      }
    },
    items: talents.map((t, idx) => ({ id: `${id}-t-${idx}`, type: "talent", name: t }))
  };
}

function makeShip(name, items, { hi = 70, cp = 100, cm = 100, rating = "Искусный", officers = [] } = {}) {
  const list = items.slice();
  list.get = (id) => list.find(i => i.id === id) || null;
  const flags = { "warhammer-dbc": {} };
  const actor = {
    id: `ship-${name}`,
    uuid: `Actor.ship-${name}`,
    name,
    type: "ship",
    isOwner: true,
    flags,
    system: {
      shipType: "cruiser",
      spMax: 100,
      voidShieldsDown: false,
      hullIntegrity: { value: hi },
      crew: { population: cp, morale: cm, moraleMax: 100, rating },
      officers,
      voidStores: {},
      supplies: { value: 6 }
    },
    items: list,
    getFlag(ns, k) { return flags[ns]?.[k]; },
    async setFlag(ns, k, v) { flags[ns] ??= {}; flags[ns][k] = v; return this; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (k === "system.hullIntegrity.value") this.system.hullIntegrity.value = v;
        else if (k === "system.crew.population") this.system.crew.population = v;
        else if (k === "system.crew.morale") this.system.crew.morale = v;
        else if (k === "system.voidShieldsDown") this.system.voidShieldsDown = v;
        else if (k.startsWith("system.voidStores.")) {
          this.system.voidStores[k.slice("system.voidStores.".length)] = v;
        } else if (k.startsWith("flags.warhammer-dbc.")) {
          flags["warhammer-dbc"][k.slice("flags.warhammer-dbc.".length)] = v;
        }
      }
      return this;
    }
  };
  prepareShipData(actor);
  return actor;
}

// ════════════════════════════════════════════════════════════════════════
//  1. VOID CREW TALENTS (80 specs: all 76 Книга Пустоты + 4 core)
// ════════════════════════════════════════════════════════════════════════

test("1. VOID_CREW_TALENT_SPECS covers 100% of all 76 Книга Пустоты talents + 4 core talents (= 80)", () => {
  const allSpecs = Object.values(VOID_CREW_TALENT_SPECS);
  assert.ok(allSpecs.length >= 68, `Expected >= 68 crew talent specs, got ${allSpecs.length}`);
  assert.equal(allSpecs.length, 80);

  const canonicalVoid = TALENT_LIBRARY.filter(t => t.folderParent === "Книга Пустоты");
  assert.equal(canonicalVoid.length, 76);

  const missing = [];
  for (const t of canonicalVoid) {
    const matched = matchVoidCrewTalent(t.name);
    if (!matched) missing.push(t.name);
  }
  assert.deepEqual(missing, [], `Unmatched Книга Пустоты talents: ${missing.join(", ")}`);

  // EN, RU, bilingual, and specialized variants all match cleanly
  assert.equal(matchVoidCrewTalent("Void Tactician")?.key, "voidTactician");
  assert.equal(matchVoidCrewTalent("Пустотный тактик")?.key, "voidTactician");
  assert.equal(matchVoidCrewTalent("Like at Home (Око Ужаса)")?.key, "likeAtHome");
  assert.equal(matchVoidCrewTalent("By the Captain’s Will")?.key, "byTheCaptainsWill");
  assert.equal(matchVoidCrewTalent("Aegis of Will / Эгида Воли")?.key, "aegisOfWill");
  assert.equal(matchVoidCrewTalent("Master Helmsman")?.key, "holdTheHelm");
});

test("2. resolveShipCrewTalents & prepareShipData: live integration with seated officer actors", () => {
  const gunner = makeOfficer("o1", "Мастер-канонир Вейл", [
    "Void Tactician / Пустотный тактик",
    "Calculation of Trajectories / Расчёт траекторий",
    "Void Ballistics / Пустотная баллистика",
    "Ordnance Master / Мастер ордонанса",
    "Master Gunner / Мастер-канонир",
    "Crack Shot / Пробивной Удар"
  ]);
  const captain = makeOfficer("o2", "Капитан Дрейк", [
    "Captain on the Bridge / Капитан на мостике",
    "By the Captain’s Will / По воле капитана",
    "Disciplinary Officer / Надзиратель за дисциплиной",
    "Guiding Hand / Направляющая рука",
    "Fire Fighter / Борец с огнём",
    "Boarder / Абордажник",
    "Ration Rationing / Нормирование пайков",
    "Air of Authority / Аура Власти",
    "Iron Discipline / Железная Дисциплина"
  ], { tradeVoidfarerRank: 3 }); // Trade (Voidfarer) +20 → +10 CR
  const tech = makeOfficer("o3", "Магос Келл", [
    "Master Enginseer / Мастер-машиновед",
    "Omnissian Congregator / Омниссианский конгрегатор",
    "Patching the Sacred Frame / Латание священного корпуса"
  ], { int: 60 });
  const nav = makeOfficer("o4", "Навигатор Орион", [
    "Navigator Primaris / Навигатор Примарис",
    "Like at Home (Вопящий Вихрь)",
    "Slingshot Master / Мастер пращи",
    "Practiced Eye (Штормовой)",
    "Concentrated Gaze / Сосредоточенный взгляд"
  ]);
  const astro = makeOfficer("o5", "Хормейстер Лайра", [
    "Frontier Choir / Хор окраин",
    "Aegis of Will / Эгида Воли",
    "Know the Enemy / Познай врага",
    "Hold the Helm / Держи штурвал"
  ]);

  const officers = [
    { id: "p1", title: "Мастер-канонир", uuid: gunner.uuid, actor: gunner },
    { id: "p2", title: "Капитан", uuid: captain.uuid, actor: captain },
    { id: "p3", title: "Магос Механикус", uuid: tech.uuid, actor: tech },
    { id: "p4", title: "Навигатор", uuid: nav.uuid, actor: nav },
    { id: "p5", title: "Хормейстер", uuid: astro.uuid, actor: astro }
  ];

  // Low CM (35) would normally inflict -15 Command penalty, but Disciplinary Officer removes CM Command penalty!
  const ship = makeShip("Гнев Императора", [makeHull()], { cm: 35, cp: 80, officers });
  const ct = ship.system.derived.crewTalents;

  assert.equal(ct.matched.length, 27);
  assert.equal(ct.bsBonus, 15, "Void Tactician (+10) + Master Gunner (+5)");
  assert.equal(ct.macroBsBonus, 5, "Void Ballistics");
  assert.equal(ct.lanceBsBonus, 5, "Void Ballistics");
  assert.equal(ct.torpedoBsBonus, 5, "Ordnance Master");
  assert.equal(ct.lockOnBonus, 5, "Calculation of Trajectories");
  assert.equal(ct.ordnanceBonus, 10, "Ordnance Master");
  assert.equal(ct.crBonus, 10, "Guiding Hand at +20 Trade (Voidfarer)");
  assert.equal(ct.firefightBonus, 20, "Fire Fighter");
  assert.equal(ct.boardingBonus, 10, "Boarder");
  assert.equal(ct.hitAndRunBonus, 10, "Boarder");
  assert.equal(ct.repairBonus, 20, "Master Enginseer +10 + Omnissian +5 + Patching +5");
  assert.equal(ct.moraleLossReduce, 2, "Ration Rationing +1 + Iron Discipline +1");
  assert.equal(ct.warpNavBonus, 40, "Navigator Primaris +10 + Like at Home +20 + Practiced Eye +10");
  assert.equal(ct.warpEncounterMod, -10, "Practiced Eye");
  assert.equal(ct.voidPsychicBonus, 10, "Concentrated Gaze +5 + Aegis of Will +5 (general)");
  assert.equal(ct.divinationPsychicBonus, 10, "Frontier Choir +10 (Divination only)");
  assert.equal(ct.slingshotBonus, 10, "Slingshot Master");
  assert.equal(ct.critMod, 1, "Crack Shot");
  assert.equal(ct.commandBonus, 25, "Captain on the Bridge +10 + By the Captain's Will +10 + Air of Authority +5");

  // Live prepareShipData wiring checks
  assert.equal(ship.system.derived.combat.crBonus, 10);
  assert.equal(ship.system.derived.combat.repairTechBonus, 20);
  assert.equal(ship.system.derived.crewMods.boardingDef, 10);
  assert.equal(ship.system.derived.penalties.command, 0, "Disciplinary Officer removes CM penalty on Command");

  // void-voyage.mjs L2 enhancements
  const normalTransit = transit({ from: 0, to: 3, start: 0, end: 5, hdw: 2, course: 10 });
  const reckonerTransit = transit({ from: 0, to: 3, start: 0, end: 5, hdw: 2, course: 10, orbitalReckoner: true });
  assert.ok(reckonerTransit.days <= normalTransit.days, "Orbital Reckoner reduces transit up to 1/3");
  const navWithTalent = routeNavigation({ category: 1, type: 5, survey: 5, light: 5, stabilityRoll: 5, knowledge: 1 }, false, ct.warpNavBonus);
  const navBase = routeNavigation({ category: 1, type: 5, survey: 5, light: 5, stabilityRoll: 5, knowledge: 1 }, false, 0);
  assert.equal(navWithTalent - navBase, 40);
});

// ════════════════════════════════════════════════════════════════════════
//  2. ALL 18/18 VOID PSYCHIC TECHNIQUES
// ════════════════════════════════════════════════════════════════════════

test("3. All 18/18 Void Psychic Techniques: canonical registry and live mechanical effects", async () => {
  const list = listVoidPsychicTechniques();
  assert.equal(list.length, 18);
  assert.equal(Object.keys(VOID_PSYCHIC_SPECS).length, 18);
  for (let i = 0; i < 18; i++) {
    assert.equal(VOID_PSYCHIC[i][2].rng, "Корабельная");
    assert.equal(list[i].name, VOID_PSYCHIC[i][0]);
  }

  const psyker = makeOfficer("psy1", "Астропат Сола", [
    "Frontier Choir / Хор окраин",
    "Aegis of Will / Эгида Воли"
  ], { wp: 60, per: 40, pr: 5, psyniscience: 65 });

  const ownFire1 = makeComp("f1", "Жилой отсек", "quarters", { status: "fire" });
  const ownFire2 = makeComp("f2", "Грузовой трюм", "hold", { status: "fire" });
  const ownShip = makeShip("Союзник", [makeHull("h-own"), ownFire1, ownFire2], {
    cm: 80, cp: 90, hi: 70,
    officers: [{ id: "op", title: "Хормейстер", uuid: psyker.uuid, actor: psyker }]
  });

  const enemyPsy = makeOfficer("epsy", "Колдун Хаоса", [], { pr: 7 });
  const tgtQuarters = makeComp("tq1", "Каюты еретиков", "quarters");
  const tgtHold = makeComp("th1", "Трюм еретиков", "hold");
  const tgtWeapon = makeComp("tw1", "Батарея", "weapon");
  const enemyShip = makeShip("Враг", [makeHull("h-en"), tgtQuarters, tgtHold, tgtWeapon], {
    cm: 75, cp: 80, hi: 60,
    officers: [{ id: "ep", title: "Колдун", uuid: enemyPsy.uuid, actor: enemyPsy }]
  });

  // 1) Unnatural Resolve: heals 1d5 + deg CM & enforces 1/encounter limit
  const rUnnat = await manifestVoidPsychicTechnique(ownShip, "unnaturalResolve", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 15, forcedEffectRoll: 4, postChat: false
  });
  assert.equal(rUnnat.success, true);
  assert.equal(rUnnat.effect.details.healed, 4 + rUnnat.deg);
  assert.equal(ownShip.system.crew.morale, 80 + 4 + rUnnat.deg);
  const rUnnatAgain = await manifestVoidPsychicTechnique(ownShip, "unnaturalResolve", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rUnnatAgain.ok, false);
  assert.equal(rUnnatAgain.reason, "encounter-limit");

  // 2) Quell Flames: extinguishes 1 + floor(deg/3) fires immediately
  const rQuell = await manifestVoidPsychicTechnique(ownShip, "quellFlames", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rQuell.success, true);
  assert.ok(rQuell.deg >= 3);
  assert.equal(rQuell.effect.details.extinguished.length, 2);
  assert.equal(ownFire1.system.status, "intact");
  assert.equal(ownFire2.system.status, "intact");

  // 3) Flash Fire: ignites deg intact non-core compartments on target ship
  const rFlash = await manifestVoidPsychicTechnique(ownShip, "flashFire", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 10, postChat: false, rng: () => 0
  });
  assert.equal(rFlash.success, true);
  assert.ok(rFlash.effect.details.ignited.length >= 2);
  assert.equal(tgtQuarters.system.status, "fire");

  // 4) Black Mark: deals 1d5 + deg CM to enemy ship
  const cmBefore = enemyShip.system.crew.morale;
  const rBlack = await manifestVoidPsychicTechnique(ownShip, "blackMark", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 15, forcedEffectRoll: 3, postChat: false
  });
  assert.equal(rBlack.success, true);
  assert.equal(enemyShip.system.crew.morale, cmBefore - (3 + rBlack.deg));

  // 5) Empyrean Storm: 1d10 + effectivePR HI ignoring armour & shields
  const hiBefore = enemyShip.system.hullIntegrity.value;
  const rStorm = await manifestVoidPsychicTechnique(ownShip, "empyreanStorm", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 15, forcedEffectRoll: 8, postChat: false
  });
  assert.equal(rStorm.success, true);
  assert.equal(rStorm.effect.details.hiDamage, 13);
  assert.equal(rStorm.effect.details.ignoreArmour, true);
  assert.equal(rStorm.effect.details.ignoreShields, true);
  assert.equal(enemyShip.system.hullIntegrity.value, hiBefore - 13);

  // 6) Psychic Deflection: +deg tempVS integrated into prepareShipData and consumable
  const rDeflect = await manifestVoidPsychicTechnique(ownShip, "psychicDeflection", {
    psykerActor: psyker, effectivePR: 6, forcedRoll: 10, postChat: false
  });
  assert.equal(rDeflect.success, true);
  prepareShipData(ownShip);
  assert.equal(ownShip.system.derived.voidPsychic.tempVS, rDeflect.deg);
  assert.equal(ownShip.system.derived.chars.voidShields, rDeflect.deg);
  const consumedVs = await consumeTempVoidShields(ownShip);
  assert.equal(consumedVs, rDeflect.deg);
  prepareShipData(ownShip);
  assert.equal(ownShip.system.derived.voidPsychic.tempVS, 0);

  // 7) Premonition: -20 at 3+ DoS (benefits from Frontier Choir +10!)
  const rPrem = await manifestVoidPsychicTechnique(ownShip, "premonition", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rPrem.success, true);
  assert.equal(rPrem.talentBonus, 15, "Frontier Choir (+10) + Aegis of Will (+5)");
  assert.equal(rPrem.effect.details.incomingHitPenalty, -20);

  // 8) Mask of the Void
  const rMask = await manifestVoidPsychicTechnique(ownShip, "maskOfTheVoid", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 20, postChat: false
  });
  assert.equal(rMask.success, true);
  assert.equal(rMask.effect.details.enemyBsPenalty, -5 * rMask.deg);

  // 9) Taking the Shot: +min(30, 10*deg) BS & consumed on use
  const rShot = await manifestVoidPsychicTechnique(ownShip, "takingTheShot", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rShot.success, true);
  assert.equal(rShot.effect.details.nextShotBsBonus, 30);
  const consumedShot = await consumeVoidPsychicEffect(ownShip, "takingTheShot");
  assert.equal(consumedShot.data.nextShotBsBonus, 30);

  // 10) Divining the Way: +1d5 DoS to next maneuver
  const rDiv = await manifestVoidPsychicTechnique(ownShip, "diviningTheWay", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, forcedEffectRoll: 4, postChat: false
  });
  assert.equal(rDiv.success, true);
  assert.equal(rDiv.effect.details.maneuverBonusDos, 4);

  // 11) The Ties That Bind: +5 * floor(deg/3)
  const rTies = await manifestVoidPsychicTechnique(ownShip, "theTiesThatBind", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rTies.success, true);
  assert.ok(rTies.effect.details.longActionBonus >= 10);

  // 12) Unseen Standard: +10 * min(Pb, floor(deg/2)) Hit&Run, halved for Boarding
  const rStd = await manifestVoidPsychicTechnique(ownShip, "unseenStandard", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 10, postChat: false
  });
  assert.equal(rStd.success, true);
  assert.equal(rStd.effect.details.boardingBonus, Math.floor(rStd.effect.details.hitAndRunBonus / 2));

  // 13 & 14) Dark Labyrinth & Dimensional Labyrinth → Tenebro-Maze (+20 boardingDef) & turn tick
  const rDark = await manifestVoidPsychicTechnique(ownShip, "darkLabyrinth", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 35, postChat: false
  });
  assert.equal(rDark.success, true);
  assert.equal(rDark.effect.details.turns, 1 + rDark.deg);
  prepareShipData(ownShip);
  assert.equal(ownShip.system.derived.voidPsychic.tenebroMaze, true);
  assert.ok(ownShip.system.derived.crewMods.boardingDef >= 20);

  const rDim = await manifestVoidPsychicTechnique(enemyShip, "dimensionalLabyrinth", {
    psykerActor: enemyPsy, effectivePR: 5, forcedRoll: 20, postChat: false
  });
  assert.equal(rDim.success, true);
  assert.equal(rDim.effect.details.turns, rDim.deg);

  // 15) Abjure the Vessel: cancels enemy's active dimensionalLabyrinth!
  const rAbj = await manifestVoidPsychicTechnique(ownShip, "abjureTheVessel", {
    psykerActor: psyker, effectivePR: 6, targetShip: enemyShip, targetEffectKey: "dimensionalLabyrinth", forcedRoll: 1, postChat: false
  });
  assert.equal(rAbj.success, true);
  assert.equal(rAbj.effect.details.cancelled, true);
  assert.equal(getActiveVoidPsychicEffects(enemyShip).active.dimensionalLabyrinth, undefined);

  // 16) Astropathic Jamming (Aegis of Will exclusion)
  const rJam = await manifestVoidPsychicTechnique(ownShip, "astropathicJamming", {
    psykerActor: psyker, effectivePR: 5, forcedRoll: 15, postChat: false
  });
  assert.equal(rJam.success, true);
  assert.equal(rJam.effect.details.radiusVU, rJam.deg);
  assert.equal(rJam.effect.details.aegisExcludeMax, rJam.deg);

  // 17) Seek the Peer (detects enemy max PR = 7!)
  const rSeek = await manifestVoidPsychicTechnique(ownShip, "seekThePeer", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 15, postChat: false
  });
  assert.equal(rSeek.success, true);
  assert.equal(rSeek.effect.details.detectedMaxPR, 7);

  // 18) Control the Weak Mind
  const rCtrl = await manifestVoidPsychicTechnique(ownShip, "controlTheWeakMind", {
    psykerActor: psyker, effectivePR: 5, targetShip: enemyShip, forcedRoll: 15, postChat: false
  });
  assert.equal(rCtrl.success, true);
  assert.equal(rCtrl.effect.details.forcedFire, true);
  assert.equal(rCtrl.effect.details.skipNextTurn, true);

  // Turn tick decrements timed techniques
  const beforeDarkTurns = getActiveVoidPsychicEffects(ownShip).active.darkLabyrinth.turnsLeft;
  await tickVoidPsychicAtTurnStart(ownShip);
  assert.equal(getActiveVoidPsychicEffects(ownShip).active.darkLabyrinth.turnsLeft, beforeDarkTurns - 1);
});

// ════════════════════════════════════════════════════════════════════════
//  3. ALL 29+ REMAINING BRIDGE ORDERS RUNTIME PERSISTENCE
// ════════════════════════════════════════════════════════════════════════

test("4. All 29+ newly persisted Bridge Orders: exact math, emergencyRep countdown, firefighting, and turn expiration", async () => {
  assert.equal(BRIDGE_ORDER_PERSIST_KEYS.length, SHIP_MANEUVERS.length + SHIP_LONG_ACTIONS.length);

  const damagedAugur = makeComp("au1", "Авгуры Мк-100", "augur", { status: "damaged", damaged: true });
  const burningHold = makeComp("hd1", "Кормовой трюм", "hold", { status: "fire" });
  const ship = makeShip("Крейсер Тест", [makeHull(), damagedAugur, burningHold], { cm: 70, cp: 80, hi: 60 });
  const enemy = makeShip("Цель", [makeHull("h-t")]);

  // evasive (-10 * deg enemy & own BS)
  await persistBridgeOrderEffect(ship, "evasive", { success: true, deg: 3 });
  assert.equal(getBridgeEffect(ship, "evasive").data.enemyHitMod, -30);
  assert.equal(getBridgeEffect(ship, "evasive").data.ownBsMod, -30);

  // newHeading (-20 BS)
  await persistBridgeOrderEffect(ship, "newHeading", { success: true, deg: 1 });
  assert.equal(getBridgeEffect(ship, "newHeading").data.ownBsMod, -20);

  // lockOn (+5 + 5*floor((deg-1)/2)) → deg 3 = +10
  await persistBridgeOrderEffect(ship, "lockOn", { success: true, deg: 3 }, { choice: "w1", target: enemy });
  assert.equal(getBridgeEffect(ship, "lockOn").data.aimerBonus, 10);

  // vulnerability (+1d5 dmg & +1 crit)
  await persistBridgeOrderEffect(ship, "vulnerability", { success: true, deg: 2 }, { target: enemy });
  assert.equal(getBridgeEffect(ship, "vulnerability").data.critMod, 1);

  // putBacks (+5 + 5*floor((deg-1)/3)) → deg 4 = +10
  await persistBridgeOrderEffect(ship, "putBacks", { success: true, deg: 4 }, { choice: "weapon" });
  assert.equal(getBridgeEffect(ship, "putBacks").data.bonus, 10);

  // holdFast & triage mitigation
  await persistBridgeOrderEffect(ship, "holdFast", { success: true, deg: 3 });
  await persistBridgeOrderEffect(ship, "triage", { success: true, deg: 2 });
  assert.equal(getBridgeEffect(ship, "holdFast").data.cmLossReduce, 3);
  assert.equal(getBridgeEffect(ship, "triage").data.cpLossReduce, 2);

  // applyShipHullDamageToActor uses vulnerabilityBonus, holdFast, and triage!
  const dmgRes = await applyShipHullDamageToActor(ship, 6, { vulnerabilityBonus: 4 });
  assert.equal(dmgRes.lost, 10);
  assert.equal(dmgRes.cpDelta, 8, "10 HI − 2 triage = 8 CP");
  assert.equal(dmgRes.cmDelta, 7, "10 HI − 3 holdFast = 7 CM");

  // aidSpirit (+5 + 5*floor((deg-1)/2)) → deg 3 = +10 MN reflected in prepareShipData
  const baseMn = ship.system.derived.chars.manoeuvrability;
  await persistBridgeOrderEffect(ship, "aidSpirit", { success: true, deg: 3 }, { choice: "mn" });
  prepareShipData(ship);
  assert.equal(ship.system.derived.chars.manoeuvrability, baseMn + 10);

  // disinfo (rolls & boosts morale for combatEnd!)
  const cmBeforeDis = ship.system.crew.morale;
  const disRes = await persistBridgeOrderEffect(ship, "disinfo", { success: true, deg: 2 }, { forcedRoll: 7 });
  assert.equal(disRes.effect.data.moraleBoost, 7);
  assert.equal(ship.system.crew.morale, cmBeforeDis + 7);
  assert.equal(disRes.effect.expiresOn, "combatEnd");

  // jamComms (10 + deg - 1 VU)
  await persistBridgeOrderEffect(ship, "jamComms", { success: true, deg: 4 }, { target: enemy });
  assert.equal(getBridgeEffect(ship, "jamComms").data.rangeVU, 13);

  // repelBoarders (+10 * deg)
  await persistBridgeOrderEffect(ship, "repelBoarders", { success: true, deg: 3 });
  assert.equal(getBridgeEffect(ship, "repelBoarders").data.boardingBonus, 30);

  // hitAndRun (2 crits choose 1 + deg HI)
  await persistBridgeOrderEffect(ship, "hitAndRun", { success: true, deg: 2 }, { target: enemy });
  assert.equal(getBridgeEffect(ship, "hitAndRun").data.hullDamage, 2);
  assert.equal(getBridgeEffect(ship, "hitAndRun").data.critsRollCount, 2);

  // firefighting extinguishes burning component immediately!
  const ffRes = await persistBridgeOrderEffect(ship, "firefighting", { success: true, deg: 1 }, { choice: "hd1" });
  assert.equal(ffRes.sideEffect.extinguishedId, "hd1");
  assert.equal(burningHold.system.status, "intact");

  // fireOnMove (min(-5, -20 + 5*floor(deg/2))) → deg 4 = -10
  await persistBridgeOrderEffect(ship, "fireOnMove", { success: true, deg: 4 });
  assert.equal(getBridgeEffect(ship, "fireOnMove").data.ownBsMod, -10);

  // focusedEfforts & warpGuidance
  await persistBridgeOrderEffect(ship, "focusedEfforts", { success: true, deg: 1 }, { choice: "o1" });
  await persistBridgeOrderEffect(ship, "warpGuidance", { success: true, deg: 1 }, { choice: "fire" });
  assert.equal(getBridgeEffect(ship, "warpGuidance").data.ignoreWarpRoll, "fire");

  // All remaining telemetry orders persist cleanly (zero dead text!)
  for (const k of [
    "activeAugury", "focusedAugury", "prepSquadron", "launchFighters", "launchPatrol",
    "launchBombers", "launchAssault", "launchTorpedoBombers", "strafe", "torpControl",
    "emergencyJump", "course", "speed", "courseSpeed", "disengage", "hail", "default"
  ]) {
    const res = await persistBridgeOrderEffect(ship, k, { success: true, deg: 2 }, { target: enemy });
    assert.equal(res.persisted, true, `Order ${k} must persist`);
    assert.ok(getBridgeEffect(ship, k), `Order ${k} must be retrievable`);
  }
  assert.equal(summarizeBridgeEffectModifiers(ship).noFireThisTurn, true);

  // emergencyRep: forcedRoll=4, deg=3 → max(1, 4 - 2) = 2 turns!
  const repRes = await persistBridgeOrderEffect(ship, "emergencyRep", { success: true, deg: 3 }, { choice: "au1", forcedRoll: 4 });
  assert.equal(repRes.sideEffect.turnsRemaining, 2);
  assert.equal(damagedAugur.system.status, "damaged");

  // Turn 1 tick: endOfTurn/nextTurn expire, combatEnd/consumed persist, emergencyRep counts down 2 → 1
  const t1 = await tickBridgeEffectsAtTurnStart(ship);
  assert.equal(getBridgeEffect(ship, "evasive"), null, "evasive expired");
  assert.ok(getBridgeEffect(ship, "disinfo"), "disinfo persists until combatEnd");
  assert.ok(getBridgeEffect(ship, "hitAndRun"), "hitAndRun persists until consumed");
  assert.equal(t1.repaired.length, 0);
  assert.equal(getBridgeEffect(ship, "emergencyRep").data.turnsRemaining, 1);

  // Turn 2 tick: emergencyRep finishes (1 → 0) and auto-repairs au1!
  const t2 = await tickBridgeEffectsAtTurnStart(ship);
  assert.equal(t2.repaired.length, 1);
  assert.equal(t2.repaired[0].id, "au1");
  assert.equal(damagedAugur.system.status, "intact");
  assert.equal(damagedAugur.system.damaged, false);

  // Consuming hitAndRun removes it
  const consumed = await consumeBridgeEffect(ship, "hitAndRun");
  assert.equal(consumed.key, "hitAndRun");
  assert.equal(getBridgeEffect(ship, "hitAndRun"), null);
  assert.ok(getActiveBridgeEffects(ship).length >= 1);
});

// ════════════════════════════════════════════════════════════════════════
//  4. WARP COMBAT TABLES + −10 DT + WARP GUIDANCE BYPASS
// ════════════════════════════════════════════════════════════════════════

test("5. Warp Combat Tables (turn/move/fire), −10 DT penalty, and warpGuidance bypass", async () => {
  const ship = makeShip("Варп-рейдер", [makeHull()]);
  const dtNormal = ship.system.derived.chars.detection;

  assert.equal(isShipInWarpCombat(ship), false);
  await setShipWarpCombat(ship, true);
  assert.equal(isShipInWarpCombat(ship), true);
  prepareShipData(ship);
  assert.equal(ship.system.derived.chars.detection, dtNormal - 10);
  assert.equal(ship.system.derived.warpCombat.noOrdnance, true);
  assert.equal(ship.system.derived.warpCombat.noBoarding, true);

  // All fire outcomes
  assert.equal((await rollWarpCombatTable(ship, "fire", { forcedRoll: 1, postChat: false })).code, "mirror");
  assert.equal((await rollWarpCombatTable(ship, "fire", { forcedRoll: 2, postChat: false })).code, "deflect");
  assert.equal((await rollWarpCombatTable(ship, "fire", { forcedRoll: 4, postChat: false })).code, "flicker");
  assert.equal((await rollWarpCombatTable(ship, "fire", { forcedRoll: 6, postChat: false })).code, "normal");
  const echo = await rollWarpCombatTable(ship, "fire", { forcedRoll: 8, forcedSubRoll: 4, postChat: false });
  assert.equal(echo.code, "echo");
  assert.equal(echo.bonusHits, 1);
  assert.equal(echo.subRoll, 4);
  const brk = await rollWarpCombatTable(ship, "fire", { forcedRoll: 10, postChat: false });
  assert.equal(brk.code, "breakthrough");
  assert.equal(brk.ignoreShields, true);
  assert.equal(brk.autoCrit, true);

  // Turn & Move outcomes
  assert.equal((await rollWarpCombatTable(ship, "turn", { forcedRoll: 1, postChat: false })).code, "reverse_turn");
  assert.equal((await rollWarpCombatTable(ship, "turn", { forcedRoll: 4, postChat: false })).code, "delay");
  assert.equal((await rollWarpCombatTable(ship, "turn", { forcedRoll: 7, postChat: false })).code, "normal");
  assert.equal((await rollWarpCombatTable(ship, "turn", { forcedRoll: 9, postChat: false })).code, "free_45");

  assert.equal((await rollWarpCombatTable(ship, "move", { forcedRoll: 2, forcedSubRoll: 3, postChat: false })).code, "drift_1d5");
  assert.equal((await rollWarpCombatTable(ship, "move", { forcedRoll: 5, postChat: false })).code, "half_spd");
  assert.equal((await rollWarpCombatTable(ship, "move", { forcedRoll: 7, postChat: false })).code, "normal");
  assert.equal((await rollWarpCombatTable(ship, "move", { forcedRoll: 10, forcedSubRoll: 5, postChat: false })).code, "boost_1d5");

  // warpGuidance bypasses fire table and consumes itself
  await persistBridgeOrderEffect(ship, "warpGuidance", { success: true, deg: 1 }, { choice: "fire" });
  const guided = await rollWarpCombatTable(ship, "fire", { forcedRoll: 1, postChat: false });
  assert.equal(guided.bypassed, true);
  assert.equal(guided.code, "normal");
  assert.equal(getBridgeEffect(ship, "warpGuidance"), null, "warpGuidance consumed after bypass");
});

// ════════════════════════════════════════════════════════════════════════
//  5. AUTO-SPREADING FIRES + TURN START INTEGRATION
// ════════════════════════════════════════════════════════════════════════

test("6. Auto-spreading fires: CP −1d5 / CM −1d10 on tick 1, upgrades to damaged & spreads to non-core intact compartment on tick 2", async () => {
  const bridge = makeComp("br1", "Мостик", "bridge");
  const drive = makeComp("dr1", "Плазменный двигатель", "drive");
  const quarters = makeComp("q1", "Жилой отсек", "quarters", { status: "fire" });
  const hold = makeComp("h2", "Грузовой трюм", "hold", { status: "intact" });
  const ship = makeShip("Горящий фрегат", [makeHull(), bridge, drive, quarters, hold], { cp: 90, cm: 90 });

  // Tick 1: deals CP −1d5 (3) and CM −1d10 (7), does NOT spread yet
  const t1 = await tickShipFires(ship, { postChat: false, cpRolls: [3], cmRolls: [7], rng: () => 0 });
  assert.equal(t1.burningCount, 1);
  assert.equal(t1.totalCpLoss, 3);
  assert.equal(t1.totalCmLoss, 7);
  assert.equal(ship.system.crew.population, 87);
  assert.equal(ship.system.crew.morale, 83);
  assert.equal(t1.damagedFromFire.length, 0);
  assert.equal(t1.spreadTo.length, 0);
  assert.equal(quarters.system.status, "fire");
  assert.equal(hold.system.status, "intact");

  // Tick 2 (unextinguished!): quarters → damaged, fire spreads to hold (skipping bridge & drive!)
  const t2 = await tickShipFires(ship, { postChat: false, cpRolls: [4], cmRolls: [6], rng: () => 0 });
  assert.equal(t2.damagedFromFire.length, 1);
  assert.equal(t2.damagedFromFire[0].id, "q1");
  assert.equal(quarters.system.status, "damaged");
  assert.equal(quarters.system.damaged, true);
  assert.equal(t2.spreadTo.length, 1);
  assert.equal(t2.spreadTo[0].id, "h2");
  assert.equal(hold.system.status, "fire");
  assert.equal(bridge.system.status, "intact");
  assert.equal(drive.system.status, "intact");

  // resolveShipTurnStart integrates bridgeTick + psychicTick + fireTick!
  const startRes = await resolveShipTurnStart(ship, { postChat: false });
  assert.ok(startRes.bridgeTick);
  assert.ok(startRes.psychicTick);
  assert.equal(startRes.fireTick.burningCount, 1);
});

// ════════════════════════════════════════════════════════════════════════
//  6. BOARDING CP/CM RESOLUTION
// ════════════════════════════════════════════════════════════════════════

test("7. Boarding CP/CM resolution incorporates crewTalents, repelBoarders, and Dark Labyrinth", async () => {
  const atkCap = makeOfficer("ac1", "Корсар", ["Boarder / Абордажник", "By the Captain’s Will / По воле капитана"]);
  const defCap = makeOfficer("dc1", "Защитник", ["Boarder / Абордажник"]);
  const attacker = makeShip("Налётчик", [makeHull("ha")], {
    cp: 90, cm: 90, hi: 70,
    officers: [{ id: "oa", title: "Капитан", uuid: atkCap.uuid, actor: atkCap }]
  });
  const defender = makeShip("Крепость", [makeHull("hd")], {
    cp: 80, cm: 80, hi: 70,
    officers: [{ id: "od", title: "Капитан", uuid: defCap.uuid, actor: defCap }]
  });

  await persistBridgeOrderEffect(defender, "repelBoarders", { success: true, deg: 2 }); // +20
  const defPsy = makeOfficer("dp1", "Библиарий", [], { wp: 60, pr: 5 });
  await manifestVoidPsychicTechnique(defender, "darkLabyrinth", { psykerActor: defPsy, effectivePR: 5, forcedRoll: 15, postChat: false });
  prepareShipData(defender);

  // Defender threshold includes repelBoarders (+20) + Dark Labyrinth (+20) + Boarder (+10)
  const resRepel = await resolveBoardingCpCm(attacker, defender, {
    attackerDos: 1, defenderDos: 4, applyDamage: true, postChat: false, rng: () => 0.5
  });
  assert.equal(resRepel.ok, true);
  assert.equal(resRepel.verdict, "repelled");
  assert.ok(resRepel.defenderThreshold > resRepel.attackerThreshold, "Defender bonuses raised threshold");
  assert.ok(resRepel.attackerLoss.cp >= 3);
  assert.ok(resRepel.attackerLoss.cm >= 3);
  assert.equal(attacker.system.crew.population, 90 - resRepel.attackerLoss.cp);

  // Attacker decisive capture when defender CM collapses
  const weakDef = makeShip("Слабая цель", [makeHull("hw")], { cp: 15, cm: 10, hi: 30 });
  const resCap = await resolveBoardingCpCm(attacker, weakDef, {
    attackerDos: 6, defenderDos: 0, applyDamage: true, postChat: false, rng: () => 0.6
  });
  assert.equal(resCap.verdict, "captured");
  assert.equal(weakDef.system.crew.morale, 0);
});

// ════════════════════════════════════════════════════════════════════════
//  7. ARCHITECTURE: STRICT L1, LINE LIMITS (< 1000), ZERO CYRILLIC \b/\w
// ════════════════════════════════════════════════════════════════════════

test("8. Architecture guard: strict L1 on void-crew-talents, line counts < 1000, void-combat <= 975, zero Cyrillic \\b/\\w regexes", () => {
  const root = process.cwd();

  // Strict L1 check on module/constants/void-crew-talents.mjs
  const l1Src = fs.readFileSync(path.join(root, "module/constants/void-crew-talents.mjs"), "utf8");
  const importMatches = [...l1Src.matchAll(/^\s*import\s+[\s\S]*?from\s*["']([^"']+)["']/gm)].map(m => m[1]);
  for (const spec of importMatches) {
    assert.ok(spec.startsWith("./"), `L1 violation in void-crew-talents.mjs: forbidden import '${spec}'`);
  }

  // Strict line-count checks
  const logicFiles = [
    "module/combat/void-bridge-orders.mjs",
    "module/combat/void-psychic-runtime.mjs",
    "module/combat/void-warp-combat.mjs",
    "module/combat/void-combat.mjs",
    "module/data/derived/ship.mjs",
    "module/helpers/void-voyage.mjs",
    "module/sheets/ship/actions-combat.mjs",
    "module/sheets/ship/weapons-fire.mjs",
    "module/sheets/ship/context.mjs"
  ];
  for (const rel of logicFiles) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 1000, `${rel} exceeds 1000 lines (${lines})`);
    if (rel === "module/combat/void-combat.mjs") {
      assert.ok(lines <= 975, `void-combat.mjs exceeds 975 lines (${lines})`);
    }
  }

  // Zero Cyrillic \b or \w regexes across all newly added files
  const newFiles = [
    "module/constants/void-crew-talents.mjs",
    "module/combat/void-bridge-orders.mjs",
    "module/combat/void-psychic-runtime.mjs",
    "module/combat/void-warp-combat.mjs"
  ];
  for (const rel of newFiles) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    const badCyrBoundary = /\/[^\n/]*\\b[^\n/]*[А-Яа-яЁё]|\/[^\n/]*[А-Яа-яЁё][^\n/]*\\b|\/[^\n/]*\\w[^\n/]*[А-Яа-яЁё]|\/[^\n/]*[А-Яа-яЁё][^\n/]*\\w/g;
    const hits = src.match(badCyrBoundary) || [];
    assert.deepEqual(hits, [], `Cyrillic \\b or \\w regex found in ${rel}: ${hits.join(", ")}`);
  }
});
