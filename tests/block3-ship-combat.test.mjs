// tests/block3-ship-combat.test.mjs
// Регрессионные тесты Блока 3: автоматизация корабельного боя и SHIP_PROPERTIES.

import test from "node:test";
import assert from "node:assert/strict";

import { prepareShipData } from "../module/data/derived/ship.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import { pickCritCompartment } from "../module/helpers/ship-damage.mjs";
import {
  resolveShipWeaponProperties,
  computeShipArcAndRange,
  resolveVoidShieldsAndHull,
  applyShipHullDamageToActor,
  applyShipCriticalToActor,
  applyIonDestabilizerUnpower,
  markShipWeaponSlowReload,
  clearShipWeaponSlowReload,
  resolveShipTurnStart
} from "../module/combat/void-combat.mjs";
import { executeCompartmentDamageControl } from "../module/sheets/ship/damage-control.mjs";

function cloneCatalogComponent(namePart, id, overrides = {}) {
  const entry = SHIP_COMPONENTS.find(c => c.name === namePart) || SHIP_COMPONENTS.find(c => c.name.includes(namePart));
  assert.ok(entry, `Catalog ship component not found: ${namePart}`);
  const sys = structuredClone(entry.system);
  sys.status = overrides.status ?? sys.status ?? "intact";
  if (overrides.weapon) Object.assign(sys.weapon, overrides.weapon);
  if (overrides.damaged !== undefined) sys.damaged = overrides.damaged;
  if (overrides.shipProps) sys.shipProps = structuredClone(overrides.shipProps);
  if (overrides.aspects !== undefined) sys.aspects = overrides.aspects;
  const item = {
    id,
    name: overrides.name || entry.name,
    type: "component",
    system: sys,
    async update(patch) {
      if ("system.status" in patch) this.system.status = patch["system.status"];
      if ("system.damaged" in patch) this.system.damaged = patch["system.damaged"];
      return this;
    }
  };
  return item;
}

function makeShipActor(items, { hi = 70, cp = 100, cm = 100, rating = "Искусный", shipType = "" } = {}) {
  const list = items.slice();
  list.get = (id) => list.find(i => i.id === id) || null;
  const flags = { "warhammer-dbc": {} };
  const actor = {
    id: "ship-test",
    name: "Тестовый корабль",
    type: "ship",
    isOwner: true,
    flags,
    system: {
      shipType,
      spMax: 100,
      voidShieldsDown: false,
      hullIntegrity: { value: hi },
      crew: { population: cp, morale: cm, rating },
      officers: [],
      supplies: { value: 6 }
    },
    items: list,
    getFlag(ns, k) { return flags[ns]?.[k]; },
    async setFlag(ns, k, v) { flags[ns] ??= {}; flags[ns][k] = v; return this; },
    async update(patch) {
      if ("system.hullIntegrity.value" in patch) this.system.hullIntegrity.value = patch["system.hullIntegrity.value"];
      if ("system.crew.population" in patch) this.system.crew.population = patch["system.crew.population"];
      if ("system.crew.morale" in patch) this.system.crew.morale = patch["system.crew.morale"];
      if ("system.voidShieldsDown" in patch) this.system.voidShieldsDown = patch["system.voidShieldsDown"];
      for (const [k, v] of Object.entries(patch)) {
        if (k.startsWith("flags.warhammer-dbc.")) {
          flags["warhammer-dbc"][k.slice("flags.warhammer-dbc.".length)] = v;
        }
      }
      return this;
    }
  };
  prepareShipData(actor);
  return actor;
}

test("1. prepareShipData: dreadnought, orbitalStrike, devastating, effectiveDistance, deadlyRamming, Skartix, Turbo, Cogitator, Battle Bridge, locationReq", () => {
  const hull = cloneCatalogComponent("Легат", "h1");
  const baseSpd = hull.system.chars.speed;
  const drive = cloneCatalogComponent("Модель Юпитер класса 8.1", "dr1");
  const skartix = cloneCatalogComponent("Катушка Скартикс (крейсеры+)", "sk1");
  const shroud = cloneCatalogComponent("Защитный кожух плазменного двигателя (Гранд/Линкоры)", "sh1");
  const bridge = cloneCatalogComponent("Боевой мостик (Крейсеры+)", "br1");
  const invBridge = cloneCatalogComponent("Мостик вторжения", "br2");
  const dropAugur = cloneCatalogComponent("Десантный сканер Бг-15", "au1");
  const cool = cloneCatalogComponent("Дополнительная система охлаждения", "dv1");
  const advPlasma = cloneCatalogComponent("Продвинутые плазменные батареи", "dv2");
  const relPlasma = cloneCatalogComponent("Дополнительные плазменные реле", "dv3");
  const lenses = cloneCatalogComponent("Просветлённые фокусирующие линзы", "ed1");
  const eye = cloneCatalogComponent("Сканер дальней пустоты «Призрачный глаз» стриксис", "au2");
  const ram = cloneCatalogComponent("Силовой таран", "rm1");
  const flicker = cloneCatalogComponent("Блок щитов Восс «Мерцание»", "vs1");
  const turbo = cloneCatalogComponent("Турбобатареи", "tb1");
  const cog = cloneCatalogComponent("Цепное звено когитаторов", "cg1");
  const broadsideWrong = cloneCatalogComponent("Бортовая батарея волкитных бомбард", "w1", { weapon: { arc: "prow" } });

  const ship = makeShipActor([
    hull, drive, skartix, shroud, bridge, invBridge, dropAugur,
    cool, advPlasma, relPlasma, lenses, eye, ram, flicker, turbo, cog, broadsideWrong
  ], { hi: 140 });

  const c = ship.system.derived.combat;
  assert.equal(c.isDreadnought, true);
  assert.ok(ship.system.derived.crewMods.boardingDef >= 20, "Dreadnought grants Internal Defense (+20)");
  assert.equal(c.orbitalStrikeBonus, 15, "Мостик вторжения (+10) + Десантный сканер (+5)");
  assert.equal(c.devastating.lance, 1);
  assert.equal(c.devastating.plasma, 4);
  assert.equal(c.effectiveDistance.lance, 2);
  assert.equal(c.effectiveDistance.plasma, 3);
  assert.equal(c.effectiveDistance.augur, 5);
  assert.deepEqual(c.deadlyRammingFormulas, ["1d10"], "с. 47, 94. Таран даёт 1d10, Легат имеет Dreadnought и Easy to Repair");
  assert.equal(c.flickeringShield, true);
  assert.equal(c.turboBatteries, true);
  assert.equal(c.crBonus, 5);
  assert.equal(c.repairTechBonus, 10);
  assert.equal(c.driveRobustRating, 4);

  // С. 88. Катушка Скартикс имеет Fast (+2).
  assert.equal(ship.system.derived.chars.speed, baseSpd + 2);

  // Если плазменный двигатель уничтожен — Катушка Скартикс не даёт прибавку
  drive.system.status = "destroyed";
  prepareShipData(ship);
  assert.equal(ship.system.derived.chars.speed, baseSpd);
  drive.system.status = "intact";

  // Location Requirements предупреждает о неверной дуге (ПБ, ЛБ поставлено в Нос)
  prepareShipData(ship);
  assert.equal(ship.system.derived.wc.locationWarnings.length, 1);
  assert.equal(ship.system.derived.wc.locationWarnings[0].id, "w1");
  broadsideWrong.system.weapon.arc = "port";
  prepareShipData(ship);
  assert.equal(ship.system.derived.wc.locationWarnings.length, 0);
});

test("2. resolveShipWeaponProperties & computeShipArcAndRange: scoped bonuses, TurboBatteries, Penetrating, Ion, Havoc, Chain/Vapour, Lifetaker", () => {
  const hull = cloneCatalogComponent("Лунный", "h1");
  const cool = cloneCatalogComponent("Дополнительная система охлаждения", "dv1");
  const advPlasma = cloneCatalogComponent("Продвинутые плазменные батареи", "dv2");
  const lenses = cloneCatalogComponent("Просветлённые фокусирующие линзы", "ed1");
  const turbo = cloneCatalogComponent("Турбобатареи", "tb1");
  const lance = cloneCatalogComponent("Кинетический лэнс", "w-lance", { weapon: { arc: "prow" } });
  const plasma = cloneCatalogComponent("Плазменная батарея системы «Риза»", "w-plasma", { weapon: { arc: "star" } });
  const phased = cloneCatalogComponent("Фазированная плазменная батарея", "w-phased", { weapon: { arc: "port" } });
  const volkite = cloneCatalogComponent("Батарея волкитных бомбард", "w-volk", { weapon: { arc: "dorsal" } });
  const bombard = cloneCatalogComponent("Бомбардировочное орудие модели Люций", "w-bomb", { weapon: { arc: "prow" } });
  const ghost = cloneCatalogComponent("Макроорудия Призрачного Света стриксис", "w-ghost", { weapon: { arc: "star" } });
  const ion = cloneCatalogComponent("Дестабилизирующие макробатареи", "w-ion", { weapon: { arc: "port" } });
  const torp = cloneCatalogComponent("Торпедный аппарат «Марс»", "w-torp", { weapon: { arc: "prow" } });

  const ship = makeShipActor([hull, cool, advPlasma, lenses, turbo, lance, plasma, phased, volkite, bombard, ghost, ion, torp]);

  const pLance = resolveShipWeaponProperties(lance, ship);
  assert.equal(pLance.penetratingArmour, true);
  assert.equal(pLance.devastatingBonus, 1);
  assert.equal(pLance.rangeBonus, 2);
  assert.equal(pLance.ignoreLongRange, false, "Турбобатареи не влияют на лэнсы");

  const pPlasma = resolveShipWeaponProperties(plasma, ship);
  assert.equal(pPlasma.isPlasma, true);
  assert.equal(pPlasma.devastatingBonus, 2);
  assert.equal(pPlasma.rangeBonus, 3);
  assert.equal(pPlasma.chainReactionTargets, 2, "Vapourisation бьёт по 2 узлам при крите 1–2");
  assert.equal(pPlasma.ignoreLongRange, true, "Турбобатареи действуют на макробатареи");

  const pPhased = resolveShipWeaponProperties(phased, ship);
  assert.equal(pPhased.chainReactionTargets, 2, "Chain Reaction (2) → 2 узла при крите 1–2");

  const pVolk = resolveShipWeaponProperties(volkite, ship);
  assert.equal(pVolk.volkite, true);
  assert.equal(pVolk.devastatingBonus, 0, "Плазменный Devastating не усиливает не-плазменный волкит");

  const pBomb = resolveShipWeaponProperties(bombard, ship);
  assert.equal(pBomb.havoc, 1);
  assert.equal(pBomb.deathFromSky, true);

  const pGhost = resolveShipWeaponProperties(ghost, ship);
  assert.equal(pGhost.lifetakerPerHit, 1);

  const pIon = resolveShipWeaponProperties(ion, ship);
  assert.equal(pIon.isIonDestabilizer, true);

  const pTorp = resolveShipWeaponProperties(torp, ship);
  assert.equal(pTorp.penetratingShields, true);

  // Геометрия: дальность плазмы +3 ПЕ и Турбобатареи снимают штраф −10 на дальней дистанции
  const atkTok = { center: { x: 0, y: 0 }, document: { rotation: 0 } };
  const basePlasmaRange = Number(plasma.system.weapon.range) || 5;
  const effPlasmaRange = basePlasmaRange + 3; // 8 ПЕ
  const tgtLong = { name: "Цель", center: { x: (effPlasmaRange + 2) * 100, y: 0 }, document: { rotation: 0 } };
  const geo = computeShipArcAndRange(ship, atkTok, tgtLong, { size: 100, distance: 1, units: "ПЕ" });
  const evPlasma = geo.evaluateWeapon(plasma);
  assert.equal(evPlasma.range, effPlasmaRange);
  assert.equal(evPlasma.band, 0, "Турбобатареи убирают штраф −10 на 1–2× дальности");
  assert.equal(evPlasma.outOfRange, false);
});

test("3. resolveVoidShieldsAndHull: Volkite ×2, Flickering Shield (1d10 ≤ 3), and Ion Destabilizer (0 HI, 1 node / 5 dmg)", () => {
  // Volkite: 3 попадания, 1 гасит щит → 2 проходят → удваиваются до 4!
  const vRes = resolveVoidShieldsAndHull({
    rawDamages: [6, 10, 12],
    voidShields: 1,
    armour: 15,
    sumDamage: true,
    volkite: true
  });
  assert.equal(vRes.shieldsUsed, 1);
  assert.equal(vRes.volkiteApplied, true);
  assert.equal(vRes.hitsAfterShields, 4);
  assert.deepEqual(vRes.passedDamages, [10, 10, 12, 12]);
  assert.equal(vRes.hullDamage, 29);

  // Flickering Shield: 2 щита против 2 попаданий; броски [2, 7] → первый перегрузился (≤3), второй поглотил!
  const fRes = resolveVoidShieldsAndHull({
    rawDamages: [8, 12],
    voidShields: 2,
    armour: 5,
    sumDamage: true,
    flickeringShield: true,
    flickerRolls: [2, 7]
  });
  assert.equal(fRes.shieldsUsed, 1);
  assert.equal(fRes.flickerFailed, 1);
  assert.deepEqual(fRes.passedDamages, [8]);
  assert.equal(fRes.hullDamage, 3);

  // Ионный взрыв: игнорирует броню, 0 HI (даже с critTriggered), 17 урона → 3 обесточенных узла
  const iRes = resolveVoidShieldsAndHull({
    rawDamages: [8, 9],
    voidShields: 0,
    armour: 25,
    sumDamage: true,
    critTriggered: true,
    isIonDestabilizer: true
  });
  assert.equal(iRes.hullDamage, 0);
  assert.equal(iRes.ionUnpoweredCount, 3);
});

test("4. applyShipHullDamageToActor: Dreadnought HI ≥ 100 immunity, threshold crossing, and Lifetaker extra CP", async () => {
  const hull = cloneCatalogComponent("Глориана", "h1");
  const ship = makeShipActor([hull], { hi: 130, cp: 100, cm: 100 });

  // Урон полностью выше HI 100: 0 потерь экипажа
  const r1 = await applyShipHullDamageToActor(ship, 20);
  assert.equal(r1.next, 110);
  assert.equal(r1.cpDelta, 0);
  assert.equal(r1.cmDelta, 0);
  assert.equal(r1.dreadnoughtProtected, true);
  assert.equal(ship.system.crew.population, 100);
  assert.equal(ship.system.crew.morale, 100);

  // Пробой пересекает 100 (110 → 85): теряется только 15 CP/CM (очки ниже 100)
  const r2 = await applyShipHullDamageToActor(ship, 25);
  assert.equal(r2.next, 85);
  assert.equal(r2.effectiveCrewHit, 15);
  assert.equal(r2.cpDelta, 15);
  assert.equal(r2.cmDelta, 15);
  assert.equal(r2.dreadnoughtProtected, true);
  assert.equal(ship.system.crew.population, 85);
  assert.equal(ship.system.crew.morale, 85);

  // Lifetaker: доп. потери CP прибавляются к потерям экипажа
  const r3 = await applyShipHullDamageToActor(ship, 5, { extraCpLoss: 3 });
  assert.equal(r3.cpDelta, 8);
  assert.equal(r3.cmDelta, 5);
  assert.equal(ship.system.crew.population, 77);
});

test("5. Critical hits: Integral immunity & parent cascade, Robust Design (own + shroud), Fragile Engine, Explosive, Multi-crit (1-2), Ion unpower", async () => {
  const hull = cloneCatalogComponent("Лунный", "h1");
  const fragileDrive = cloneCatalogComponent("Модель Мезия Тета-7", "dr1");
  const warp = cloneCatalogComponent("Стрелов-1", "wp1");
  const skartix = cloneCatalogComponent("Катушка Скартикс (крейсеры+)", "sk1");
  const shroud = cloneCatalogComponent("Защитный кожух плазменного двигателя (Фрегаты/Лёгкие/Крейсеры/Линейные)", "sh1");
  const microJump = cloneCatalogComponent("Установка микропрыжков (Лёгкие крейсеры/Крейсеры)", "mj1");
  const armBridge = cloneCatalogComponent("Бронированный мостик (Крейсеры+)", "br1");
  const torpExp = cloneCatalogComponent("Торпедный аппарат «Марс»", "w1", { weapon: { arc: "prow" } });
  const hold = cloneCatalogComponent("Раздельный грузовой трюм", "hd1");
  const quarters = cloneCatalogComponent("Отсеки насильно набранных (Крейсеры/Гранд)", "qt1");

  const ship = makeShipActor([hull, fragileDrive, warp, skartix, shroud, microJump, armBridge, torpExp, hold, quarters], { hi: 70 });

  // 5a) Integral никогда не выбирается прямой целью крита (даже если не-integral не осталось)
  const integralOnlyShip = makeShipActor([hull, skartix, shroud]);
  assert.equal(pickCritCompartment(integralOnlyShip, 2).component, null);

  // 5b) Robust Design (4+) на Бронированном мостике (крит 8): бросок 6 → выдержал!
  const cBridgeOk = await applyShipCriticalToActor(ship, 8, { postChat: false, robustRoll: 6 });
  assert.equal(cBridgeOk.resisted, true);
  assert.equal(armBridge.system.status, "intact");

  // 5c) Внешний Защитный кожух плазменного двигателя (Robust Design 4+) защищает хрупкий двигатель на броске 5
  const cDriveSaved = await applyShipCriticalToActor(ship, 6, { postChat: false, robustRoll: 5 });
  assert.equal(cDriveSaved.resisted, true);
  assert.equal(fragileDrive.system.status, "intact");

  // 5d) При провале Robust Design (бросок 2) Fragile Engine на крите 6 сразу РАЗРУШАЕТ двигатель и каскадно обесточивает Integral (Plasma Drive)!
  const cDriveBoom = await applyShipCriticalToActor(ship, 6, { postChat: false, robustRoll: 2 });
  assert.equal(cDriveBoom.resisted, false);
  assert.equal(fragileDrive.system.status, "destroyed");
  assert.equal(skartix.system.status, "unpowered");
  assert.equal(shroud.system.status, "unpowered");
  assert.equal(microJump.system.status, "intact", "Integral: Warp Drive не затронут гибелью плазменного двигателя");
  assert.equal(cDriveBoom.cascadedUnpowered.length, 2);

  // 5e) Explosive: крит 2 по торпедному аппарату с explosiveRoll=5 (≤10) и уроном 7 → узел уничтожен, кораблю −7 HI
  const hiBefore = ship.system.hullIntegrity.value;
  const cExp = await applyShipCriticalToActor(ship, 2, {
    componentId: "w1",
    postChat: false,
    explosiveRoll: 5,
    explosiveDmgRoll: 7
  });
  assert.equal(torpExp.system.status, "destroyed");
  assert.equal(cExp.explosions.length, 1);
  assert.equal(ship.system.hullIntegrity.value, hiBefore - 7);

  // 5f) Multi-crit (Vapourisation / Chain Reaction count=2) на крите 1 бьёт 2 разных узла
  const cMulti = await applyShipCriticalToActor(ship, 1, { count: 2, postChat: false, rng: () => 0 });
  assert.equal(cMulti.targets.length, 2);
  assert.notEqual(cMulti.targets[0].componentId, cMulti.targets[1].componentId);
  assert.equal(ship.items.get(cMulti.targets[0].componentId).system.status, "depressurized");
  assert.equal(ship.items.get(cMulti.targets[1].componentId).system.status, "depressurized");

  // 5g) Ion Destabilizer unpower: обесточивает запитанный узел, уважает Robust Design
  const ionShip = makeShipActor([
    cloneCatalogComponent("Лунный", "h2"),
    cloneCatalogComponent("Бронированный мостик (Крейсеры+)", "b2"),
    cloneCatalogComponent("Отсеки насильно набранных (Крейсеры/Гранд)", "q2")
  ]);
  const ionRes = await applyIonDestabilizerUnpower(ionShip, 2, { postChat: false, rng: () => 0, robustRoll: 8 });
  assert.equal(ionRes.resisted.length, 1, "Бронированный мостик выдержал (8 ≥ 4)");
  assert.equal(ionRes.unpowered.length, 1, "Каюты пустотников обесточены");
  assert.equal(ionShip.items.get("q2").system.status, "unpowered");
});

test("6. Slow Reload lifecycle & Damage Control modifiers (Боевой мостик +10, Цепное звено +5 CR, Archeotech −20)", async () => {
  const hull = cloneCatalogComponent("Лунный", "h1");
  const nova = cloneCatalogComponent("Нова-орудие модели Марс", "w-nova", { weapon: { arc: "prow" } });
  const battleBridge = cloneCatalogComponent("Боевой мостик (Крейсеры+)", "br1");
  const cog = cloneCatalogComponent("Цепное звено когитаторов", "cg1");
  const archHold = cloneCatalogComponent("Стазис-трюм", "hd1", { status: "damaged", damaged: true });
  const normalQuarters = cloneCatalogComponent("Отсеки насильно набранных (Крейсеры/Гранд)", "qt1", { status: "damaged", damaged: true });

  const ship = makeShipActor([hull, nova, battleBridge, cog, archHold, normalQuarters], { rating: "Искусный" });

  // Slow Reload: выстрел → 2; Ход 2 → 1 (пропускает); Ход 3 → 0 (готово)
  await markShipWeaponSlowReload(ship, "w-nova", 2);
  prepareShipData(ship);
  assert.deepEqual(ship.system.derived.combat.slowReloadIds, ["w-nova"]);

  const t2 = await resolveShipTurnStart(ship, { postChat: false });
  assert.deepEqual(t2.stillReloading, [nova.name]);
  assert.deepEqual(t2.reloadedReady, []);

  const t3 = await resolveShipTurnStart(ship, { postChat: false });
  assert.deepEqual(t3.stillReloading, []);
  assert.deepEqual(t3.reloadedReady, [nova.name]);
  prepareShipData(ship);
  assert.deepEqual(ship.system.derived.combat.slowReloadIds, []);

  await markShipWeaponSlowReload(ship, "w-nova", 2);
  await clearShipWeaponSlowReload(ship, "w-nova");
  prepareShipData(ship);
  assert.deepEqual(ship.system.derived.combat.slowReloadIds, []);

  // Damage Control: CR 40 + Цепное звено (+5) + Боевой мостик (+10) = порог 55 для обычного узла
  const repNormal = await executeCompartmentDamageControl(ship, "qt1", "repair", {
    skipDialog: true,
    rollValue: 50,
    postChat: false
  });
  assert.equal(repNormal.threshold, 55);
  assert.equal(repNormal.success, true);

  // Archeotech узел (Стазис-трюм): 40 + 5 + 10 − 20 = порог 35
  const repArch = await executeCompartmentDamageControl(ship, "hd1", "repair", {
    skipDialog: true,
    rollValue: 30,
    postChat: false
  });
  assert.equal(repArch.threshold, 35);
  assert.equal(repArch.success, true);
});

test("concurrent hits read the latest hull and report only actual crew losses", async t => {
  const ship = makeShipActor([], { hi: 12, cp: 11, cm: 7 });
  const update = ship.update.bind(ship);
  t.mock.method(ship, "update", async patch => { await Promise.resolve(); return update(patch); });
  const hit = n => applyShipHullDamageToActor(ship, n);
  const hits = await Promise.all([hit(2), hit(3)]);
  assert.deepEqual(hits.map(r => [r.cur, r.next]), [[12, 10], [10, 7]]);
  const last = await applyShipHullDamageToActor(ship, 20, { extraCpLoss: 6 });
  assert.deepEqual([last.lost, last.cpDelta, last.cmDelta], [7, 6, 2]);
  assert.equal(ship.system.hullIntegrity.value, 0);
  assert.equal(ship.system.crew.population, 0);
  assert.equal(ship.system.crew.morale, 0);
});

test("cancelled hull, ion and critical damage does not report success or create phantom hits", async t => {
  const drive = cloneCatalogComponent("Модель Юпитер класса 8.1", "drive-veto");
  const ship = makeShipActor([drive]);
  t.mock.method(ship, "update", async () => null, { times: 1 });
  t.mock.method(drive, "update", async () => null);
  const damage = await applyShipHullDamageToActor(ship, 5);
  assert.equal(damage.ok, false);
  assert.equal(damage.lost, 0);
  const ion = await applyIonDestabilizerUnpower(ship, 1, { postChat: false, robustRoll: 1 });
  assert.equal(ion.ok, false);
  assert.deepEqual(ion.unpowered, []);
  const crit = await applyShipCriticalToActor(ship, 4, {
    componentId: drive.id, postChat: false, robustRoll: 1
  });
  assert.equal(crit.ok, false);
  assert.deepEqual(crit.targets, []);
  assert.equal((await applyShipHullDamageToActor(ship, 5)).next, 65);
});
