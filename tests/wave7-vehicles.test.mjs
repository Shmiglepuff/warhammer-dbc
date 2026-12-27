// tests/wave7-vehicles.test.mjs
// Пакет P3.13 (Техника и Дредноуты — полная автоматизация):
//  • Мост талантов экипажа и Дредноутов (L1) + интеграция в prepareVehicleData
//  • Все 50 черт техники (включая Legion, Indestructible Chassis, Multi-Targeter)
//  • Щит Волнореза: пассивная защита Лба/Бортов, активный Разряд, блокировка и перезарядка
//  • Эшелоны высоты, валидация шасси, расчёт и применение Крушения
//  • Авто-запись критических поломок в system.damageStates и пересчёт derived
//  • Таран: таланты экипажа и автоматический ответный урон от крупной цели
//  • Свойства Виража (Jink), Пожара (Sarcophagus Bastion), Спаренного оружия, Реакций и UI-контекста
//  • Архитектурные стражи: строгий L1, <= 1000 строк, ноль кириллических \b / \w регэкспов

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  VEHICLE_CREW_TALENT_SPECS,
  resolveVehicleCrewTalents
} from "../module/constants/vehicle-crew-talents.mjs";
import { VEHICLE_ALTITUDE_BANDS } from "../module/constants/vehicle.mjs";
import { VEHICLE_TRAITS } from "../module/constants/vehicle-traits.mjs";
import { VEHICLE_LIBRARY } from "../module/constants/vehicle-library.mjs";
import { prepareVehicleData } from "../module/data/derived/vehicle.mjs";
import {
  getAllowedAltitudeBands,
  setVehicleAltitude,
  calculateVehicleCrash,
  applyVehicleCrash,
  dischargeWaveSerpentShield,
  rechargeWaveSerpentShield,
  applyDamageToVehicle,
  extractCritDamageStates,
  resolveRam,
  calculateRamCounterDamage,
  detectTargetRamAbsorption,
  _performSwerve,
  tickVehicleFire
} from "../module/combat/vehicle.mjs";
import { vehicleTargetAttackMods } from "../module/combat/vehicle-defense.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reaction-tracker.mjs";
import { resolveAttackHit } from "../module/combat/attack/hit-roll.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { prepareVehicleContext } from "../module/sheets/vehicle/context.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeCrewActor({
  id = "crew_1",
  name = "Пилот",
  race = "human",
  legion = "",
  size = 0,
  chars = {},
  talents = [],
  operate = 45
} = {}) {
  const base = {
    ws: { total: 40, base: 40, bonus: 4 },
    bs: { total: 40, base: 40, bonus: 4 },
    s:  { total: 40, base: 40, bonus: 4 },
    t:  { total: 40, base: 40, bonus: 4 },
    ag: { total: 40, base: 40, bonus: 4 },
    int:{ total: 40, base: 40, bonus: 4 },
    per:{ total: 40, base: 40, bonus: 4 },
    wp: { total: 40, base: 40, bonus: 4 },
    fel:{ total: 35, base: 35, bonus: 3 }
  };
  const merged = {};
  for (const [k, v] of Object.entries(base)) merged[k] = { ...v, ...(chars[k] || {}) };
  return {
    id,
    uuid: `Actor.${id}`,
    name,
    type: "character",
    system: {
      race,
      size,
      sizeTotal: size,
      geneSeed: { legion },
      characteristics: merged,
      skills: { operate: { total: operate } },
      groupSkills: { operate: [{ specialty: "Surface", total: operate }] }
    },
    items: talents.map((t, i) => typeof t === "string"
      ? { id: `tal_${id}_${i}`, name: t, type: "talent", system: {} }
      : t)
  };
}

function makeVehicle({
  id = "veh_test",
  name = "Химера",
  chassisType = "tracked",
  spd = 12,
  man = 0,
  size = 3,
  operate = 40,
  armour = { front: 22, side: 18, rear: 12 },
  structure = { value: 20, max: 20, critical: 0 },
  altitude = "ground",
  faction = "imperial-guard",
  dreadnought = { enabled: false, sanity: 50, sanityMax: 50, sarcophagus: 10 },
  stations = [],
  items = [],
  specialRules = [],
  factionRules = [],
  damageStates = [],
  flags = {}
} = {}) {
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type: "vehicle",
    isOwner: true,
    items,
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      faction,
      vehicleClass: name,
      vehicleType: chassisType === "walker" ? "walker" : "tank",
      manoeuvrability: man,
      operate,
      size,
      altitude,
      fireRounds: 0,
      chassis: { type: chassisType, spd, spdDamage: 0, manoeuvreDamage: 0, strength: chassisType === "walker" ? 60 : 0, unnaturalS: 0 },
      armour: { ...armour },
      structure: { ...structure },
      voidShields: { count: 0, max: 0, activeStructure: 20 },
      dreadnought: { ...dreadnought },
      stations,
      specialRules,
      factionRules,
      options: [],
      variants: [],
      damageStates: [...damageStates]
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) { this.flags ??= {}; this.flags[ns] ??= {}; this.flags[ns][key] = val; },
    async update(patch) {
      for (const [p, v] of Object.entries(patch || {})) {
        const parts = p.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
    }
  };
  return actor;
}

function withMockFoundry(rollQueue, fn) {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevConfig = globalThis.CONFIG;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;

  const messages = [];
  const queue = [...rollQueue];
  globalThis.Roll = class MockRoll {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      const next = queue.length ? queue.shift() : 5;
      this.total = typeof next === "function" ? next(this.formula) : next;
      return this;
    }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor?.name || "System" }),
    create: async (data) => { messages.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.game = {
    settings: { get: () => "publicroll" },
    user: { isGM: true, targets: new Set() }
  };
  const warns = [];
  globalThis.ui = { notifications: { warn: m => warns.push(m), info: () => {} } };

  return Promise.resolve()
    .then(() => fn({ messages, warns }))
    .finally(() => {
      globalThis.Roll = prevRoll;
      globalThis.ChatMessage = prevChat;
      globalThis.CONFIG = prevConfig;
      globalThis.game = prevGame;
      globalThis.ui = prevUi;
    });
}

test("1. VEHICLE_CREW_TALENT_SPECS покрывает все каноничные таланты Пилота, Всадника и Дредноута (EN + RU)", () => {
  assert.ok(VEHICLE_CREW_TALENT_SPECS.length >= 29, `Ожидалось >= 29 талантов, получено ${VEHICLE_CREW_TALENT_SPECS.length}`);

  for (const spec of VEHICLE_CREW_TALENT_SPECS) {
    const role = Array.isArray(spec.roles) && spec.roles.length ? spec.roles[0] : "pilot";
    const [enPart, ruPart] = spec.name.split("/").map(s => s.trim());

    // Проверка английского имени
    const enActor = makeCrewActor({ id: `en_${spec.key}`, name: "EN", talents: [enPart] });
    const resEn = resolveVehicleCrewTalents([{ role, actor: enActor }]);
    assert.ok(resEn.matched.some(m => m.key === spec.key), `Не распознано EN-имя: ${enPart} (${spec.key})`);

    // Проверка русского имени
    if (ruPart) {
      const ruActor = makeCrewActor({ id: `ru_${spec.key}`, name: "RU", talents: [ruPart] });
      const resRu = resolveVehicleCrewTalents([{ role, actor: ruActor }]);
      assert.ok(resRu.matched.some(m => m.key === spec.key), `Не распознано RU-имя: ${ruPart} (${spec.key})`);
    }
  }

  // Пассажир не даёт бонусы пилота/стрелка
  const passActor = makeCrewActor({ id: "pass1", name: "Десантник", talents: ["Pedal to Metal", "Tank Ace", "Jink"] });
  const passRes = resolveVehicleCrewTalents([{ role: "passenger", actor: passActor }]);
  assert.equal(passRes.matched.length, 0, "Пассажиры не должны активировать таланты управления/стрельбы техники");
});

test("2. Интеграция талантов экипажа и Дредноута в prepareVehicleData (вкл. порог <50% Fury of the Ancients)", () => {
  const dreadPilot = makeCrewActor({
    id: "dread_p1",
    name: "Брат Древний",
    race: "astartes",
    legion: "XIII",
    chars: { s: { total: 60, bonus: 6 }, ag: { total: 40, bonus: 4 }, per: { total: 45, bonus: 4 } },
    talents: [
      "Fury of the Ancients / Ярость Древних",
      "Sarcophagus Bastion / Бастион Саркофага",
      "Eternal Vigil / Вечное Бдение",
      "Relentless Advance / Неумолимое Наступление",
      "Twin-Linked Mastery / Мастер Спаренных Орудий",
      "Siege Breaker / Сокрушитель Осады",
      "Crushing Stride / Сокрушающая Поступь",
      "Adamantine Parry / Адамантиевое Парирование"
    ]
  });

  const dread = makeVehicle({
    id: "dread_1",
    name: "Дредноут Кастраферрум",
    chassisType: "walker",
    spd: 6,
    size: 2,
    armour: { front: 30, side: 26, rear: 18 },
    structure: { value: 24, max: 30, critical: 0 },
    faction: "dreadnought",
    dreadnought: { enabled: true, sanity: 50, sanityMax: 50, sarcophagus: 10 },
    stations: [{ id: "st_p", role: "pilot", actor: dreadPilot }]
  });

  // При >= 50% Структуры Ярость Древних ещё не активна
  prepareVehicleData(dread);
  const dFull = dread.system.derived;
  assert.equal(dFull.isDreadnought, true);
  assert.equal(dFull.crewTalents.matched.length, 8);
  assert.equal(dFull.crewTalents.furyActive, false, "При 24/30 Структуры Ярость Древних ещё спит");
  assert.equal(dFull.crewTalents.wsBonus, 10, "Только +10 WS от Адамантиевого Парирования");
  assert.equal(dFull.crewTalents.bsBonus, 15, "Relentless Advance (+10) + Twin-Linked Mastery (+5)");
  assert.equal(dFull.crewTalents.twinLinkedBonus, 1);
  assert.equal(dFull.crewTalents.critReduce, 2);
  assert.equal(dFull.crewTalents.sarcophagusBonus, 12);
  assert.equal(dFull.crewTalents.siegeBonusDmg, 4);
  assert.equal(dFull.crewTalents.siegeBonusPen, 4);
  assert.equal(dFull.crewTalents.sanityLossHalved, true);
  assert.equal(dFull.armour.front, 32, "Sarcophagus Bastion даёт +2 ко всей броне");
  assert.equal(dFull.ramMods.bonusDice, 1);
  assert.equal(dFull.ramMods.pen, 8, "Crushing Stride (+4) + Siege Breaker (+4)");

  // При падении Структуры ниже 50% Ярость Древних активируется автоматически!
  dread.system.structure.value = 12;
  prepareVehicleData(dread);
  const dLow = dread.system.derived;
  assert.equal(dLow.crewTalents.furyActive, true);
  assert.equal(dLow.crewTalents.wsBonus, 20, "Adamantine Parry (+10) + Fury of the Ancients (+10)");
  assert.equal(dLow.crewTalents.unnaturalSBonus, 2);
  assert.equal(dLow.strengthBonus, 8, "floor(60/10) + 2 Un.S от Ярости Древних");
  assert.equal(dLow.crewTalents.stunImmune, true);

  // Реакции Дредноута с Adamantine Parry (+1 parryOnly)
  const reacts = calcDetailedReactions(dread);
  assert.equal(reacts.parryOnly, 1, "Adamantine Parry даёт +1 Реакцию только на Парирование");
  assert.equal(reacts.total, 2);

  // Защитные модификаторы (vehicleTargetAttackMods)
  const defMods = vehicleTargetAttackMods(dread, { isMelee: true });
  assert.equal(defMods.ignoreParrySizePenalty, true);
  assert.ok(defMods.notes.some(n => /Адамантиевое Парирование/i.test(n)));
  assert.ok(defMods.notes.some(n => /Ярость Древних/i.test(n)));
});

test("3. Все 60 черт в VEHICLE_TRAITS (вкл. 10 Liber Aeternum) имеют автоматизированные флаги; Legion, Indestructible Chassis и Multi-Targeter работают", async () => {
  assert.equal(VEHICLE_TRAITS.length, 60);
  const noFx = VEHICLE_TRAITS.filter(t => {
    const fx = t.system?.effects || {};
    return !Object.values(fx).some(v => v !== false && v !== 0 && v !== "" && v != null);
  });
  assert.deepEqual(noFx.map(t => t.name), [], "Не должно оставаться черт без автоматизируемых флагов");

  // Legion: Астартес получает синергию (0 штрафа), обычный человек получает −20
  const marine = makeCrewActor({ id: "sm1", name: "Тактический Десантник", race: "astartes", legion: "VII", size: 1, chars: { s: { total: 45, bonus: 8 } } });
  const mortal = makeCrewActor({ id: "ig1", name: "Гвардеец", race: "human", size: 0, chars: { s: { total: 35, bonus: 3 } } });

  const rhinoAstartes = makeVehicle({
    name: "Носорог",
    stations: [{ id: "d1", role: "driver", actor: marine }],
    items: [
      { id: "tr_leg", name: "Легион / Legion", type: "vehicleTrait", system: { effects: { legion: true } } },
      { id: "tr_ind", name: "Неразрушимое Шасси / Indestructible Chassis", type: "vehicleTrait", system: { effects: { indestructibleChassis: true } } },
      { id: "tr_mt", name: "Мультиприцел / Multi-Targeter", type: "vehicleTrait", system: { effects: { multiTargeter: true } } }
    ]
  });
  prepareVehicleData(rhinoAstartes);
  assert.equal(rhinoAstartes.system.derived.legion, true);
  assert.equal(rhinoAstartes.system.derived.legionSynergy, true);
  assert.equal(rhinoAstartes.system.derived.legionPenalty, 0);
  assert.equal(rhinoAstartes.system.derived.indestructibleChassis, true);
  assert.equal(rhinoAstartes.system.derived.multiTargeter, true);
  assert.equal(rhinoAstartes.system.derived.critReduce, 1, "Indestructible Chassis даёт −1 к тяжести критов");

  const rhinoMortal = makeVehicle({
    name: "Трофейный Носорог",
    stations: [{ id: "d2", role: "driver", actor: mortal }],
    items: [{ id: "tr_leg2", name: "Легион / Legion", type: "vehicleTrait", system: { effects: { legion: true } } }]
  });
  prepareVehicleData(rhinoMortal);
  assert.equal(rhinoMortal.system.derived.legionSynergy, false);
  assert.equal(rhinoMortal.system.derived.legionPenalty, -20);
  assert.equal(rhinoMortal.system.derived.manoeuvreMod, -20);
});

test("4. Щит Волнореза: пассивная защита Лба/Бортов (но не Кормы), активный Разряд, блок дубля, отключение защиты и Перезарядка", async () => {
  const wsSpec = VEHICLE_LIBRARY.find(v => /Волновой Змей/i.test(v.name));
  assert.ok(wsSpec);
  const ws = makeVehicle({
    id: "ws_1",
    name: wsSpec.name,
    chassisType: "skimmer",
    spd: 30,
    size: 3,
    armour: { front: 25, side: 22, rear: 18 },
    structure: { value: 25, max: 25, critical: 0 },
    faction: "asuryani",
    specialRules: structuredClone(wsSpec.system.specialRules),
    factionRules: structuredClone(wsSpec.system.factionRules)
  });

  prepareVehicleData(ws);
  assert.equal(ws.system.derived.waveSerpentShield, true);
  assert.equal(ws.system.derived.waveSerpentDischarged, false);
  assert.equal(ws.system.derived.waveSerpentDeflector, 30);
  assert.equal(ws.system.derived.deflector, 30);

  await withMockFoundry([20, 15, 18, 6, 10], async ({ messages }) => {
    // 1) Выстрел в Лоб: d100=20 <= 30 → отражён Щитом Волнореза!
    const rFront = await applyDamageToVehicle(ws, { rawDamage: 40, penetration: 10, side: "front", attackerName: "Орк" });
    assert.equal(rFront.deflected, true);
    assert.equal(ws.system.structure.value, 25);

    // 2) Выстрел в Корму: Щит Волнореза НЕ защищает Корму (d100 не тратится, броня 18 − 10 = 8, урон 20 − 8 = 12)
    const rRear = await applyDamageToVehicle(ws, { rawDamage: 20, penetration: 10, side: "rear", attackerName: "Орк" });
    assert.equal(rRear.deflected, false);
    assert.equal(rRear.net, 12);
    assert.equal(ws.system.structure.value, 13);

    // 3) Активный Разряд Щита Волнореза (X=2 цепочка): 2d10+2 E, Pen 4, Spray 20м, отключение на 1d10+1
    const dis = await dischargeWaveSerpentShield(ws, { chainStrength: 2 });
    assert.equal(dis.ok, true);
    assert.equal(dis.strength, 2);
    assert.equal(dis.formula, "2d10 + 2");
    assert.equal(dis.pen, 4);
    assert.equal(dis.range, 20);
    assert.equal(dis.discharged, true);
    assert.equal(ws.getFlag("warhammer-dbc", "waveSerpentDischarged"), true);
    assert.ok(messages.some(m => m.content.includes("wh-apply-dmg-btn") && m.content.includes("Разряд Щита Волнореза")));

    // 4) Повторный разряд блокируется!
    const dis2 = await dischargeWaveSerpentShield(ws);
    assert.equal(dis2.ok, false);

    // 5) После пересчёта derived щит отключён (deflector = 0), и удар в Лоб больше не отражается!
    prepareVehicleData(ws);
    assert.equal(ws.system.derived.waveSerpentDischarged, true);
    assert.equal(ws.system.derived.deflector, 0);
    const rFrontDown = await applyDamageToVehicle(ws, { rawDamage: 30, penetration: 0, side: "front", attackerName: "Орк" });
    assert.equal(rFrontDown.deflected, false);
    assert.equal(rFrontDown.net, 5, "30 урона − 25 AP Лба = 5 урона (щит разряжен)");
    assert.equal(ws.system.structure.value, 8);

    // 6) Перезарядка восстанавливает щит и пассивную защиту!
    const rec = await rechargeWaveSerpentShield(ws);
    assert.equal(rec.ok, true);
    assert.equal(ws.getFlag("warhammer-dbc", "waveSerpentDischarged"), false);
    prepareVehicleData(ws);
    assert.equal(ws.system.derived.waveSerpentDischarged, false);
    assert.equal(ws.system.derived.deflector, 30);
  });
});

test("5. Эшелоны высоты, валидация ходовой, модификаторы стрельбы с земли и Крушение (вкл. Fall Breaks и таланты)", async () => {
  // Гусеничный танк не может взлетать
  const tank = makeVehicle({ name: "Леман Русс", chassisType: "tracked" });
  prepareVehicleData(tank);
  assert.equal(getAllowedAltitudeBands(tank).canFly, false);
  const badAlt = await setVehicleAltitude(tank, "high", { silent: true });
  assert.equal(badAlt.ok, false);

  // Скиммер с Техникой Небес и Тормозами Падения + Ас Пилот
  const acePilot = makeCrewActor({ id: "ace1", name: "Эльдар-Ас", chars: { ag: { total: 50, bonus: 5 } }, talents: ["Ace Pilot", "Jink", "Roll With It"] });
  const skimmer = makeVehicle({
    name: "Сокол",
    chassisType: "skimmer",
    spd: 30,
    size: 3,
    operate: 55,
    armour: { front: 25, side: 22, rear: 18 },
    structure: { value: 25, max: 25, critical: 0 },
    stations: [{ id: "p1", role: "pilot", actor: acePilot }],
    items: [
      { id: "t_coh", name: "Техника Небес / Craft of Heavens", type: "vehicleTrait", system: { effects: { craftOfHeavens: true, swerveReroll: true, extraSwerveReaction: true } } },
      { id: "t_fb", name: "Тормоза Падения / Fall Breaks", type: "vehicleTrait", system: { effects: { fallBreaks: true } } },
      { id: "t_vc", name: "Космолет / Voidcraft", type: "vehicleTrait", system: { effects: { voidcraft: true } } }
    ]
  });
  prepareVehicleData(skimmer);

  assert.deepEqual(getAllowedAltitudeBands(skimmer).bands, ["ground", "low", "high", "orbit"]);
  assert.equal(VEHICLE_ALTITUDE_BANDS.high.rangedFromGroundMod, -20);

  await withMockFoundry([22, 3, 7], async ({ messages }) => {
    const up = await setVehicleAltitude(skimmer, "high");
    assert.equal(up.ok, true);
    assert.equal(skimmer.system.altitude, "high");
    prepareVehicleData(skimmer);
    assert.equal(skimmer.system.derived.altitude, "high");
    assert.equal(skimmer.system.derived.altitudeRangedMod, -20);

    // Стрельба с земли по цели на Высокой высоте получает −20 (и 0 при Skyfire!)
    const groundFire = vehicleTargetAttackMods(skimmer, { isMelee: false, skyfire: false });
    assert.ok(groundFire.hitMods.some(m => m.key === "veh_altitude" && m.mod === -20));
    const skyfire = vehicleTargetAttackMods(skimmer, { isMelee: false, skyfire: true });
    assert.equal(skyfire.hitMods.some(m => m.key === "veh_altitude"), false);

    // Расчёт Крушения с Fall Breaks на Низкой высоте смягчается до Приземной
    const calcLowFb = calculateVehicleCrash(skimmer, { altitude: "low", pilotDos: 2, terrain: "open", useFallBreaks: true });
    assert.equal(calcLowFb.fallBreaksTriggered, true);
    assert.equal(calcLowFb.effectiveAltKey, "ground");
    assert.ok(calcLowFb.dosReduce === 6 && calcLowFb.crashTalentReduce > 0);

    // Применение Крушения на Низкой высоте: сбрасывает altitude в ground, применяет урон и записывает поломку Fall Breaks
    skimmer.system.altitude = "low";
    const crashRes = await applyVehicleCrash(skimmer, { altitude: "low", pilotDos: 1, terrain: "rough", useFallBreaks: true });
    assert.equal(crashRes.ok, true);
    assert.equal(skimmer.system.altitude, "ground");
    assert.ok(skimmer.system.damageStates.some(s => /Ходовая\s+Часть\s+Повреждена/i.test(s.label)));
    assert.ok(messages.some(m => m.content.includes("Крушение")));
  });
});

test("6. applyDamageToVehicle авто-записывает криты (Пожар, Ходовая, Прицельные Системы) в system.damageStates → prepareVehicleData", async () => {
  const tank = makeVehicle({
    name: "Химера-Тест",
    chassisType: "tracked",
    spd: 12,
    armour: { front: 10, side: 10, rear: 10 },
    structure: { value: 2, max: 20, critical: 0 }
  });
  prepareVehicleData(tank);

  // 1) Пробитие в Ходовую с уходом в крит 9 (Ходовая Часть Уничтожена + Пожар!)
  await withMockFoundry([], async () => {
    const r1 = await applyDamageToVehicle(tank, {
      rawDamage: 21, // 21 - 10 AP = 11 net; 2 struct → 0, crit = 9
      penetration: 0,
      side: "side",
      vehicleLocation: "Ходовая",
      attackerName: "Лазпушка"
    });
    assert.equal(r1.gotCrit, true);
    assert.equal(tank.system.structure.critical, 9);
    assert.ok(tank.system.damageStates.some(s => /Ходовая\s+Часть\s+Уничтожена/i.test(s.label)));
    assert.ok(tank.system.damageStates.some(s => /^Пожар$/i.test(s.label)));
    assert.ok(tank.system.damageStates.some(s => /Критические\s+Повреждения/i.test(s.label)));
  });

  // Сразу после пересчёта derived отражает все штрафы без ручного добавления состояний!
  prepareVehicleData(tank);
  assert.equal(tank.system.derived.onFire, true);
  assert.equal(tank.system.derived.tracksBroken, true);
  assert.equal(tank.system.derived.effSpd, 0);
  assert.equal(tank.system.derived.swerveDisabled, true);
  assert.equal(tank.system.derived.damagePenalty, -40, "Критические Повреждения (−20) + Пожар (−20)");

  // 2) Экстремальный крит 6 в Орудие → Прицельные Системы Уничтожены → firePenalty −20 дополнительно
  const extractedSights = extractCritDamageStates("weapon", 6, "Уничтожены прицельные приспособления. Поломка «Прицельные Системы Уничтожены».", {
    structureValue: 15, structureMax: 20, structureCrit: 0
  });
  assert.ok(extractedSights.some(e => e.key === "sights-destroyed"));

  // 3) Бастион Саркофага снижает уровень крита на −2 и перебрасывает детонацию Пожара
  const bastionPilot = makeCrewActor({ id: "sb1", name: "Ветеран", talents: ["Sarcophagus Bastion", "Put That Out!"] });
  const dread = makeVehicle({
    name: "Дредноут-Бастион",
    chassisType: "walker",
    armour: { front: 10, side: 10, rear: 10 },
    structure: { value: 20, max: 20, critical: 0 },
    dreadnought: { enabled: true },
    stations: [{ id: "p1", role: "pilot", actor: bastionPilot }],
    damageStates: [{ id: "f1", kind: "effect", label: "Пожар" }]
  });
  prepareVehicleData(dread);
  // В fire.mjs: первый 1d10=10 (+1 ход = 11 >= 10 детонация), Бастион перебрасывает 1d10=2 (+1 = 3 < 10 — спасение!)
  await withMockFoundry([10, 2], async () => {
    const fRes = await tickVehicleFire(dread);
    assert.equal(fRes.rerolled, true);
    assert.equal(fRes.detonated, false);
    assert.equal(dread.system.structure.value, 20, "Детонация отменена перебросом Бастиона Саркофага");
  });
});

test("7. Таран (таланты экипажа + автоматический ответный удар), Вираж (Jink) и Twin-Linked Mastery", async () => {
  const ramDriver = makeCrewActor({
    id: "rd1",
    name: "Безумный Мехвод",
    chars: { ag: { total: 40, bonus: 4 }, per: { total: 35, bonus: 3 } },
    talents: ["Roadkill", "Deadly Ram", "Armoured Warfare", "Jink"]
  });
  const trukk = makeVehicle({
    id: "trukk1",
    name: "Боевой Транспорт",
    chassisType: "wheeled",
    spd: 18,
    size: 3,
    operate: 45,
    armour: { front: 20, side: 14, rear: 12 },
    structure: { value: 20, max: 20, critical: 0 },
    stations: [{ id: "d1", role: "driver", actor: ramDriver }]
  });
  prepareVehicleData(trukk);

  // Armoured Warfare: +3 Лоб AP → 23, −3 ответного урона; Deadly Ram: +1d10, +2 Pen, −4 ответного; Roadkill: +1d10, +4 урон, +3 Pen
  assert.equal(trukk.system.derived.armour.front, 23);
  assert.equal(trukk.system.derived.ramMods.bonusDice, 2);
  assert.equal(trukk.system.derived.ramMods.bonusFlat, 4);
  assert.equal(trukk.system.derived.ramMods.pen, 5);
  assert.equal(trukk.system.derived.ramMods.counterReduce, 7);

  // Расчёт ответного урона Тарана
  const targetTank = makeVehicle({ name: "Ленд Рейдер", armour: { front: 35, side: 35, rear: 30 } });
  prepareVehicleData(targetTank);
  assert.equal(detectTargetRamAbsorption(targetTank), 35);

  const counterCalc = calculateRamCounterDamage({ targetAbsorption: 35, fast: true, ramCounterReduce: 7, dieRoll: 8 });
  assert.equal(counterCalc.dieFormula, "1d10");
  assert.equal(counterCalc.total, 36, "35 + 8 - 7 = 36");

  // Авто-применение ответного урона в Лобовую AP при resolveRam
  await withMockFoundry([18, 8], async () => {
    const res = await resolveRam(trukk, { fast: true, targetBigger: true, targetAbsorption: 35, autoApplyCounter: true });
    assert.equal(res.diceCount, 4, "1 база + 1 разгон + 2 таланты");
    assert.equal(res.dmg, 23 + 18 + 4, "Лоб.AP 23 + бросок 18 + Roadkill 4");
    assert.equal(res.counterApplied, true);
    assert.equal(res.counter.total, 36);
    assert.equal(trukk.system.structure.value, 20 - (36 - 23), "Ответный урон 36 − 23 Лоб.AP = 13 урона в Структуру");
  });

  // Вираж с Jink: первый бросок провален (90), Jink перебрасывает без штрафа за Размер (−30) → порог выше на 30, бросок 50 успешен!
  await withMockFoundry([90, 50], async () => {
    const sw = await _performSwerve(trukk, 0, 1, 1);
    assert.equal(sw.ok, true);
    assert.equal(sw.rerolled, true);
    assert.equal(sw.test.success, true, "Переброс Jink без штрафа за Размер успешен");
  });

  // Twin-Linked Mastery на машине даёт +2 доп. попадания (всего 3 вместо 2) при успехе обоих бросков
  const gunner = makeCrewActor({ id: "gn1", name: "Стрелок", talents: ["Twin-Linked Mastery"] });
  const pred = makeVehicle({
    id: "pred1",
    name: "Хищник",
    stations: [{ id: "g1", role: "gunner", actor: gunner }]
  });
  prepareVehicleData(pred);
  const twinLas = {
    id: "w1",
    name: "Спаренная Лазпушка",
    type: "weapon",
    system: {
      weaponClass: "heavy",
      damage: "5d10+10",
      damageType: "energy",
      penetration: 10,
      rof_single: 1,
      rof_semi: 0,
      rof_full: 0,
      magazineCur: 10,
      magazineMax: 10,
      weaponProps: [{ key: "twinLinked" }]
    },
    async update() {}
  };
  await withMockFoundry([12, 20], async () => {
    const profile = buildAttackProfile(pred, twinLas, "single", {});
    const hitRes = await resolveAttackHit(pred, twinLas, profile, {
      charKey: "bs", threshold: 50, rofMode: "single", aimTarget: null, opts: { skipAmmo: true }, attackTargets: []
    });
    assert.equal(hitRes.twinBoth, true);
    assert.equal(hitRes.hitsCount, 3, "Базовое 1 + Спаренное 1 + Мастер Спаренных Орудий 1 = 3 попадания");
  });
});

test("8. Контекст листа техники (prepareVehicleContext) отдаёт высоту, Щит Волнореза, таланты экипажа и бейджи черт", () => {
  const pilot = makeCrewActor({ id: "ctx_p1", name: "Экзарх", talents: ["Hotshot Pilot", "Tank Ace"] });
  const wsSpec = VEHICLE_LIBRARY.find(v => /Волновой Змей/i.test(v.name));
  const actor = makeVehicle({
    name: wsSpec.name,
    chassisType: "skimmer",
    spd: 30,
    faction: "asuryani",
    stations: [{ id: "s1", role: "pilot", actor: pilot }],
    specialRules: structuredClone(wsSpec.system.specialRules),
    items: [
      { id: "tr1", name: "Мультиприцел / Multi-Targeter", type: "vehicleTrait", system: { effects: { multiTargeter: true } } }
    ]
  });
  prepareVehicleData(actor);
  const ctx = { actor, system: actor.system, isGM: true };
  prepareVehicleContext({ actor, isEditable: true }, ctx);

  assert.equal(ctx.altitudeControl.canFly, true);
  assert.ok(ctx.altitudeControl.options.length >= 2);
  assert.ok(ctx.waveSerpent?.present);
  assert.equal(ctx.waveSerpent.discharged, false);
  assert.equal(ctx.crewTalents.count, 2);
  assert.ok(ctx.combatFeatureBadges.some(b => /Мультиприцел/i.test(b.text)));
  assert.equal(ctx.hasTacticalStrip, true);
});

test("9. Архитектурные стражи: строгий L1 для vehicle-crew-talents.mjs, <= 1000 строк и 0 кириллических \\b/\\w", () => {
  // 1) vehicle-crew-talents.mjs — строго L1 (импорты только из ./ в module/constants/ или вообще без импортов)
  const vctPath = path.join(ROOT, "module/constants/vehicle-crew-talents.mjs");
  const vctSrc = fs.readFileSync(vctPath, "utf8");
  const impRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|import\s*\()\s*["']([^"']+)["']/g;
  let m;
  while ((m = impRe.exec(vctSrc)) !== null) {
    assert.ok(m[1].startsWith("./"), `vehicle-crew-talents.mjs нарушает L1, импортируя: ${m[1]}`);
  }

  // 2) Проверка всех затронутых файлов на <= 1000 строк (вне constants/) и отсутствие кириллических \b / \w
  const touched = [
    "module/constants/vehicle.mjs",
    "module/constants/vehicle-traits.mjs",
    "module/constants/vehicle-crew-talents.mjs",
    "module/data/derived/vehicle/traits-effects.mjs",
    "module/data/derived/vehicle/crew-operate.mjs",
    "module/data/derived/vehicle/index.mjs",
    "module/combat/vehicle.mjs",
    "module/combat/vehicle/altitude-crash.mjs",
    "module/combat/vehicle/damage.mjs",
    "module/combat/vehicle/ram.mjs",
    "module/combat/vehicle/swerve.mjs",
    "module/combat/vehicle/fire.mjs",
    "module/combat/vehicle/terrain.mjs",
    "module/combat/vehicle/repair.mjs",
    "module/combat/vehicle-defense.mjs",
    "module/sheets/vehicle/context.mjs",
    "module/sheets/vehicle/context-crew-rules.mjs",
    "module/sheets/vehicle/context-weapons.mjs",
    "module/sheets/vehicle/fire-dialog.mjs",
    "module/sheets/vehicle/listeners-combat.mjs"
  ];

  // Проверка, что внутри regex-литералов нет \b или \w рядом с кириллицей
  const cyrBwRe = /\\(?:b|w)[^/\n]*[а-яёА-ЯЁ]|[а-яёА-ЯЁ][^/\n]*\\(?:b|w)/;
  for (const rel of touched) {
    const full = path.join(ROOT, rel);
    const src = fs.readFileSync(full, "utf8");
    const lines = src.split(/\r?\n/);
    if (!rel.startsWith("module/constants/")) {
      assert.ok(lines.length <= 1000, `${rel} превышает лимит 1000 строк: ${lines.length}`);
    }
    lines.forEach((line, idx) => {
      assert.equal(cyrBwRe.test(line), false, `Найден кириллический \\b/\\w в ${rel}:${idx + 1}: ${line.trim()}`);
    });
  }
});
