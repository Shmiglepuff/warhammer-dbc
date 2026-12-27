// tests/v050-vehicles-and-houserules.test.mjs
// Полный набор юнит- и регрессионных тестов релиза v0.5.0:
//  • Хоумрулы hrDaemonShells (27 оболочек, 74 орудия, 2 снаряжения) и hrExpandedDiseases (35 болезней + 6 штаммов)
//  • Книга Техники Аэльдари (40 машин, 335 орудий, 103 модификации, 50 черт)
//  • Derived-автоматика, защита техники, Haywire, реакции Виража, лист техники, HUD и world-sync

import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  HOUSERULE_KEYS,
  isDaemonShellsEnabled,
  isExpandedDiseasesEnabled,
  isHouseruleDocAllowed
} from "../module/helpers/houserules.mjs";
import {
  HR_DAEMON_SHELL_VEHICLES,
  HR_DAEMON_SHELL_WEAPONS,
  HR_DAEMON_SHELL_EQUIPMENT
} from "../module/constants/houserule-daemon-shells.mjs";
import {
  DISEASE_LIBRARY,
  HR_DISEASE_LIBRARY,
  BLOOM_STRAINS,
  DISEASE_TYPES
} from "../module/constants/diseases.mjs";
import { AELDARI_BOOK_VEHICLES } from "../module/constants/aeldari-vehicles-book.mjs";
import { VEHICLE_LIBRARY } from "../module/constants/vehicle-library.mjs";
import { VEHICLE_WEAPONS } from "../module/constants/vehicle-weapons-library.mjs";
import { VEHICLE_EQUIPMENT } from "../module/constants/vehicle-equipment.mjs";
import { VEHICLE_TRAITS } from "../module/constants/vehicle-traits.mjs";
import { prepareVehicleData } from "../module/data/derived/vehicle.mjs";
import { vehicleTargetAttackMods } from "../module/combat/vehicle-defense.mjs";
import { haywireTableResult } from "../module/hooks/weapon-prop-effects.mjs";
import {
  calcDetailedReactions,
  computeAccurateDefenseScores
} from "../module/automation/combat/reaction-tracker.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { prepareVehicleContext } from "../module/sheets/vehicle/context.mjs";
import { loadCanonicalCatalog, planActorSync } from "../module/seed/world-sync.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HTML_TAG_RE = /<\/?(?:p|b|i|br|div|span|ul|li|h[1-6]|table|tr|td)\b[^>]*>/i;

test("1. Хоумрул-тумблеры hrDaemonShells и hrExpandedDiseases выключены по умолчанию и корректно фильтруют документы", () => {
  assert.equal(HOUSERULE_KEYS.daemonShells, "hrDaemonShells");
  assert.equal(HOUSERULE_KEYS.expandedDiseases, "hrExpandedDiseases");
  assert.equal(isDaemonShellsEnabled(), false);
  assert.equal(isExpandedDiseasesEnabled(), false);

  const coreDoc = { name: "Сокол", system: { book: "aeldari-tech", houserule: "" } };
  const shellDoc = { name: "Квестор", system: { book: "houserules", houserule: "daemonShells" } };
  const disDoc = { name: "Стеклянная Чума", system: { book: "houserules", houserule: "expandedDiseases" } };

  assert.equal(isHouseruleDocAllowed(coreDoc), true);
  assert.equal(isHouseruleDocAllowed(shellDoc), false);
  assert.equal(isHouseruleDocAllowed(disDoc), false);
  assert.equal(isHouseruleDocAllowed(shellDoc, { daemonShells: true }), true);
  assert.equal(isHouseruleDocAllowed(disDoc, { expandedDiseases: true }), true);
  assert.equal(isHouseruleDocAllowed(shellDoc, { expandedDiseases: true }), false);
});

test("2. Демонические Оболочки (27 машин, 74 орудия, 2 снаряжения) и Расширенные Болезни (35 + 6 штаммов) чисты и без коллизий", () => {
  assert.equal(HR_DAEMON_SHELL_VEHICLES.length, 27);
  assert.equal(HR_DAEMON_SHELL_WEAPONS.length, 74);
  assert.equal(HR_DAEMON_SHELL_EQUIPMENT.length, 2);
  assert.equal(HR_DISEASE_LIBRARY.length, 35);
  assert.equal(DISEASE_LIBRARY.length, 49);
  assert.equal(BLOOM_STRAINS.length, 6);
  assert.equal(DISEASE_TYPES.artificial, "Искусственная болезнь");

  const disNames = new Set();
  for (const d of DISEASE_LIBRARY) {
    assert.equal(disNames.has(d.name), false, `Дубликат болезни: ${d.name}`);
    disNames.add(d.name);
    for (const f of ["description", "symptoms", "vectors", "cure"]) {
      assert.equal(HTML_TAG_RE.test(String(d.system?.[f] || "")), false, `HTML в ${d.name}.${f}`);
    }
  }

  // Проверяем знаковые оболочки и ресурсные пулы
  const byName = new Map(HR_DAEMON_SHELL_VEHICLES.map(v => [v.name, v]));
  const centurion = [...byName.values()].find(v => /Plague Centurion|Чумной Центурион/i.test(v.name));
  assert.ok(centurion, "Чумной Центурион присутствует");
  assert.equal(centurion.system.daemonShell.enabled, true);
  assert.equal(centurion.system.daemonShell.resourceMax, 70);

  const silverTower = [...byName.values()].find(v => /Silver Tower|Серебряная Башня/i.test(v.name));
  assert.ok(silverTower, "Серебряная Башня Тзинча присутствует");
  assert.equal(silverTower.system.daemonShell.resourceMax, 80000);

  const soulGrinders = HR_DAEMON_SHELL_VEHICLES.filter(v => /Дробитель Душ|Soul Grinder/i.test(v.name));
  assert.equal(soulGrinders.length, 5, "Базовый Дробитель Душ + 4 посвящённых варианта Богов Хаоса");

  // Проверяем, что Plague Mortar имеет корректный Toxic (2d10, 4) без битого сплита
  const plagueMortar = HR_DAEMON_SHELL_WEAPONS.find(w => /Plague Mortar/i.test(w.name));
  assert.ok(plagueMortar, "Plague Mortar найден");
  assert.ok(plagueMortar.system.weaponProps.some(p => p.key === "toxic"), "Toxic распарсен в weaponProps");
});

test("3. Книга Техники Аэльдари + Некроны (Liber Aeternum): все 40 машин Аэльдари, 145 техники, 366 орудий, 108 модификаций, 60 черт без HTML и артефактов", () => {
  assert.equal(AELDARI_BOOK_VEHICLES.length, 40);
  assert.equal(VEHICLE_LIBRARY.length, 145);
  assert.equal(VEHICLE_WEAPONS.length, 366);
  assert.equal(VEHICLE_EQUIPMENT.length, 108);
  assert.equal(VEHICLE_TRAITS.length, 60);

  const byFaction = {};
  for (const v of AELDARI_BOOK_VEHICLES) {
    byFaction[v.faction] = (byFaction[v.faction] || 0) + 1;
    assert.ok(v.factionRules?.length >= 1, `${v.name} должен иметь factionRules`);
    assert.ok(v.specialRules?.length >= 1, `${v.name} должен иметь specialRules`);
    assert.equal(HTML_TAG_RE.test(v.lore || ""), false, `HTML в lore у ${v.name}`);
    assert.equal(/Стр\.\s*$/.test(v.lore || ""), false, `Артефакт "Стр." у ${v.name}`);
    assert.equal(/ОРУДИЯ:\s*$/.test(v.lore || ""), false, `Артефакт "ОРУДИЯ:" у ${v.name}`);
  }
  assert.deepEqual(byFaction, { asuryani: 26, drukhari: 10, harlequins: 3, exodites: 1 });

  // Точечные проверки критических исправлений книги
  const razorwing = AELDARI_BOOK_VEHICLES.find(v => /Бритвокрыл/i.test(v.name));
  assert.ok(razorwing);
  assert.equal(razorwing.chassis.type, "plane", "Бритвокрыл — Самолёт (plane), а не скиммер");

  const gravPlat = AELDARI_BOOK_VEHICLES.find(v => /Грав.*Платформа|Grav Platform/i.test(v.name));
  assert.ok(gravPlat);
  assert.equal(gravPlat.crew.length, 0, "Гравитационная Платформа автономна (0 экипажа)");

  const waveSerpent = AELDARI_BOOK_VEHICLES.find(v => /Волновой Змей/i.test(v.name));
  assert.ok(waveSerpent.specialRules.some(r => /Волнорез/i.test(r.name)), "У Волнового Змея есть правило Волнорез");

  const voidMine = VEHICLE_WEAPONS.find(w => /Void Mine|Пустотная Мина/i.test(w.name));
  assert.ok(voidMine, "Пустотная Мина добавлена в VEHICLE_WEAPONS");
  assert.equal(voidMine.system.damage, "8d10+25");
  assert.equal(voidMine.system.penetration, 20);

  const necroMissile = VEHICLE_WEAPONS.find(w => /Necrotoxin Missile/i.test(w.name));
  assert.ok(necroMissile, "Necrotoxin Missile найден");
  assert.ok(necroMissile.system.weaponProps.some(p => p.key === "toxic"), "Toxic (6, 3d10) корректно распарсен");
  assert.ok(necroMissile.system.weaponProps.some(p => p.key === "tearing"), "Tearing присутствует у Necrotoxin Missile");

  const haywireCannon = VEHICLE_WEAPONS.find(w => /Haywire Cannon/i.test(w.name));
  assert.ok(haywireCannon?.system.weaponProps.some(p => p.key === "haywire"), "Haywire (X, Yd5) корректно распарсен");
});

test("4. Автоматика техники: derived, vehicleTargetAttackMods, реакции Виража, Haywire и исправление бага tracks/track", () => {
  const waveSerpentSpec = VEHICLE_LIBRARY.find(v => /Волновой Змей/i.test(v.name));
  const actor = {
    id: "veh_ws_1",
    name: waveSerpentSpec.name,
    type: "vehicle",
    system: {
      ...structuredClone(waveSerpentSpec.system),
      operate: 50,
      stations: []
    },
    items: [
      {
        id: "t_holo",
        name: "Голополе Эльдар / Eldar Holofield",
        type: "vehicleTrait",
        system: { effects: { holoField: true, flickerfield: true } }
      },
      {
        id: "t_wb",
        name: "Психокость / Wraithbone Chassis",
        type: "vehicleTrait",
        system: { effects: { wraithbone: true, haywireImmune: true } }
      },
      {
        id: "t_heavens",
        name: "Техника Небес / Craft of Heavens",
        type: "vehicleTrait",
        system: { effects: { swerveReroll: true, extraSwerveReaction: true } }
      },
      {
        id: "g_spec",
        name: "Спектральное Поле",
        type: "vehicleGear",
        system: { active: true, effects: { apVsLaserCover: 20 } }
      },
      {
        id: "g_star",
        name: "Звездный Двигатель",
        type: "vehicleGear",
        system: { active: true, effects: { spdMod: 5 } }
      }
    ]
  };

  prepareVehicleData(actor);
  const d = actor.system.derived;
  assert.equal(d.holoField, true);
  assert.equal(d.wraithbone, true);
  assert.equal(d.haywireImmune, true);
  assert.equal(d.swerveReroll, true);
  assert.equal(d.extraSwerveReaction, true);
  assert.equal(d.apVsLaserCover, 20);
  assert.equal(d.effSpd, waveSerpentSpec.system.chassis.spd + 5, "Звездный Двигатель даёт +5 SPD");
  assert.equal(d.isDreadnought, false, "Эльдарская техника НЕ отображает панель Дредноута");

  // vehicleTargetAttackMods: дальний бой против Голополя → -20, Size -2, запрет Прицеливания/Избирательной
  const rangedMods = vehicleTargetAttackMods(actor, { isMelee: false, isPointBlank: false, isLaser: true });
  assert.ok(rangedMods.hitMods.some(m => m.mod === -20));
  assert.equal(rangedMods.sizeDelta, -2);
  assert.equal(rangedMods.blockAim, true);
  assert.equal(rangedMods.blockCalledShot, true);
  assert.ok(rangedMods.notes.some(n => /Спектральное Поле/i.test(n)));

  // В упор Голополе не даёт -20
  const pbMods = vehicleTargetAttackMods(actor, { isMelee: false, isPointBlank: true, isLaser: false });
  assert.equal(pbMods.hitMods.some(m => m.mod === -20), false);

  // В ближнем бою Скиммер даёт -10
  const meleeMods = vehicleTargetAttackMods(actor, { isMelee: true, isPointBlank: false, isLaser: false });
  assert.ok(meleeMods.hitMods.some(m => m.mod === -10));

  // Реакции и числовой swerveScore
  const react = calcDetailedReactions(actor);
  assert.equal(react.dodgeOnly, 1, "Техника Небес даёт +1 Реакцию (только на Вираж)");
  assert.equal(react.total, 2);
  const def = computeAccurateDefenseScores(actor, { attackType: "ranged" });
  assert.equal(def.vehiclePick, "swerve");
  assert.ok(Number.isFinite(def.swerveScore) && def.swerveScore > 0, `swerveScore должен быть числовым (${def.swerveScore})`);

  // Таблица Haywire
  for (const roll of [1, 3, 5, 7, 9]) {
    const hw = haywireTableResult(roll);
    assert.ok(hw?.tier && hw?.text, `haywireTableResult(${roll}) возвращает запись таблицы`);
  }

  // Регрессия: в module/combat/vehicle.mjs нет старого бага locKey === "tracks"
  const vehCombatSrc = fs.readFileSync(path.join(ROOT, "module", "combat", "vehicle.mjs"), "utf8");
  assert.equal(/locKey\s*===\s*["']tracks["']/.test(vehCombatSrc), false, "Баг locKey === 'tracks' устранён");
});

test("5. Включаемая автоматика Расширенных Болезней уважает тумблер hrExpandedDiseases и покровительство Нургла", () => {
  const makeChar = (patron) => ({
    id: "char_dis_1",
    name: patron === "nurgle" ? "Чумной Десантник" : "Гвардеец",
    type: "character",
    system: {
      race: "human",
      alignment: patron === "nurgle" ? "nurgle" : "imperial",
      patron: patron || "",
      characteristics: {
        ws: { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        bs: { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        s:  { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        t:  { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        ag: { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        int:{ base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        per:{ base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        wp: { base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        fel:{ base: 40, value: 40, advances: 0, mod: 0, unnatural: 0, total: 40, bonus: 4 },
        inf:{ base: 30, value: 30, advances: 0, mod: 0, unnatural: 0, total: 30, bonus: 3 }
      },
      skills: { acrobatics: { rank: "known", misc: 0, total: 40 } },
      wounds: { value: 12, max: 12, critical: 0, bonus: 0, ablative: [] },
      fatigue: { value: 0, max: 8 },
      conditions: {},
      movement: { half: 4, full: 8, charge: 12, run: 24 },
      armor: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 }
    },
    items: [
      {
        id: "d1",
        name: "Бесконечное Нагноение (В)",
        type: "disease",
        system: { active: true, houserule: "expandedDiseases", god: "nurgle" }
      },
      {
        id: "d2",
        name: "Ползучая Оспа (В)",
        type: "disease",
        system: { active: true, houserule: "expandedDiseases", god: "nurgle" }
      }
    ],
    effects: []
  });

  // Когда тумблер ВЫКЛЮЧЕН — болезни ничего не меняют
  const cOff = makeChar("");
  prepareCharacterData(cOff);
  assert.equal(cOff.system.characteristics.t.total, 40, "При выключенном hrExpandedDiseases Бесконечное Нагноение не даёт +5 T");

  // Включаем hrExpandedDiseases через мок game.settings
  const prevGame = globalThis.game;
  globalThis.game = {
    settings: {
      settings: new Map([["warhammer-dbc.hrExpandedDiseases", true]]),
      get: (ns, key) => ns === "warhammer-dbc" && key === "hrExpandedDiseases"
    }
  };
  try {
    const mortal = makeChar("");
    prepareCharacterData(mortal);
    assert.equal(mortal.system.characteristics.t.total, 45, "При включенном hrExpandedDiseases Бесконечное Нагноение даёт +5 T");
    assert.equal(mortal.system.movement.halfMove, 3, "Ползучая Оспа снижает SPD на −1 смертному");

    const nurglite = makeChar("nurgle");
    prepareCharacterData(nurglite);
    assert.equal(nurglite.system.characteristics.t.total, 45, "Нурглит сохраняет дар +5 T от Бесконечного Нагноения");
    assert.equal(nurglite.system.movement.halfMove, 4, "Нурглит игнорирует штраф −1 SPD от Ползучей Оспы");
  } finally {
    globalThis.game = prevGame;
  }
});

test("6. Лист техники (фасад <= 140 строк), контекст уникальных свойств и неразрушающая синхронизация world-sync", async () => {
  const sheetSrc = fs.readFileSync(path.join(ROOT, "module", "sheets", "vehicle-sheet.mjs"), "utf8");
  const lines = sheetSrc.split(/\r?\n/).length;
  assert.ok(lines <= 140, `vehicle-sheet.mjs должен оставаться тонким фасадом <= 140 строк (сейчас ${lines})`);

  const waveSpec = VEHICLE_LIBRARY.find(v => /Волновой Змей/i.test(v.name));
  const questorSpec = HR_DAEMON_SHELL_VEHICLES.find(v => /Questor|Квестор/i.test(v.name));

  // Контекст листа техники отображает все особые свойства, опции и скрывает Дредноут
  const wsActor = {
    id: "v_ctx_1",
    name: waveSpec.name,
    type: "vehicle",
    system: structuredClone(waveSpec.system),
    items: []
  };
  prepareVehicleData(wsActor);
  const ctx = { actor: wsActor, system: wsActor.system, isGM: true };
  prepareVehicleContext({ actor: wsActor, _activeTab: "vehicle" }, ctx);
  assert.ok(ctx.specialRules.length >= 1, "В контексте листа техники есть specialRules");
  assert.ok(ctx.factionRules.length >= 1, "В контексте листа техники есть factionRules");
  assert.equal(ctx.isDreadnought, false);
  assert.equal(HTML_TAG_RE.test(ctx.loreText || ""), false);

  // World-sync для техники: подтягивает правила/лор/опции и сохраняет состояние игрока
  const catalog = await loadCanonicalCatalog();
  const oldWave = {
    id: "world_veh_1",
    name: waveSpec.name,
    type: "vehicle",
    system: {
      ...structuredClone(waveSpec.system),
      lore: "",
      specialRules: [],
      factionRules: [],
      structure: { value: 14, max: 35, critical: 2 },
      fireRounds: 1,
      damageStates: [{ id: "dmg1", label: "Пожар" }],
      stations: [{ id: "st1", role: "pilot", uuid: "Actor.p1", name: "Эльдар-пилот", img: "" }],
      notes: "Личная заметка ГМа по танку"
    },
    items: []
  };
  const plan = planActorSync(oldWave, catalog);
  assert.ok(Array.isArray(plan.actorPatch["system.specialRules"]) && plan.actorPatch["system.specialRules"].length > 0, "world-sync подтягивает specialRules техники");
  assert.ok(plan.actorPatch["system.lore"], "world-sync подтягивает чистый lore техники");
  assert.equal("system.structure" in plan.actorPatch, false, "Повреждения структуры не затираются");
  assert.equal("system.structure.value" in plan.actorPatch, false);
  assert.equal("system.fireRounds" in plan.actorPatch, false, "Пожар не затирается");
  assert.equal("system.damageStates" in plan.actorPatch, false, "Поломки не затираются");
  assert.equal("system.stations" in plan.actorPatch, false, "Экипаж на станциях не затирается");
  assert.equal("system.notes" in plan.actorPatch, false, "Заметки ГМа не затираются");

  // World-sync для Демонической Оболочки сохраняет текущий ресурс resourceValue
  const oldShell = {
    id: "world_shell_1",
    name: questorSpec.name,
    type: "vehicle",
    system: {
      ...structuredClone(questorSpec.system),
      specialRules: [],
      daemonShell: { ...structuredClone(questorSpec.system.daemonShell), resourceValue: 7 }
    },
    items: []
  };
  const shellPlan = planActorSync(oldShell, catalog);
  assert.ok(shellPlan.actorPatch["system.specialRules"]?.length > 0);
  if (shellPlan.actorPatch["system.daemonShell"]) {
    assert.equal(shellPlan.actorPatch["system.daemonShell"].resourceValue, 7, "Текущий ресурс оболочки сохранён");
  }
});

test("7. Обновление Книги Техники Аэльдари: ребаланс характеристик, Титаническое Голополе −3 Size, глобальный пилот, новые опции и орудия", () => {
  const veh = (name) => AELDARI_BOOK_VEHICLES.find(v => v.name === name);
  const wpn = (name) => VEHICLE_WEAPONS.find(w => w.name === name);
  const gear = (name) => VEHICLE_EQUIPMENT.find(g => g.name === name);

  // Ребаланс основных машин
  assert.deepEqual(veh("Эльдарский Джетбайк").ap, [14, 12, 12]);
  assert.equal(veh("Эльдарский Джетбайк").struct, 12);
  assert.deepEqual(veh("Шершень").ap, [20, 18, 16]);
  assert.equal(veh("Шершень").chassis.spd, 36);
  assert.deepEqual(veh("Боевой Шагоход").ap, [15, 15, 15]);
  assert.equal(veh("Боевой Шагоход").struct, 16);
  assert.equal(veh("Боевой Шагоход").chassis.spd, 18);
  assert.ok(veh("Боевой Шагоход").traits.some(t => (t?.name || t) === "Open Topped"));

  // Грав-танки: 25/22/18, Struct 25, Rugged; Волновой Змей — 3 слота оружия
  for (const gt of ["Огненная Призма", "Огненный Шторм", "Ночной Ткач", "Волновой Змей", "Варп Охотник"]) {
    assert.deepEqual(veh(gt).ap, [25, 22, 18], `${gt} AP`);
    assert.equal(veh(gt).struct, 25, `${gt} struct`);
    assert.ok(veh(gt).traits.includes("Rugged"), `${gt} Rugged`);
  }
  assert.equal(veh("Волновой Змей").weapons.length, 3, "У Волнового Змея 3 оружейных слота (нос + 2 турели)");
  assert.deepEqual(veh("Яд").ap, [16, 14, 14]);
  assert.equal(veh("Яд").size, 2);
  assert.deepEqual(veh("Рейдер").ap, [18, 16, 16]);
  assert.deepEqual(veh("Пустотный Ткач Арлекинов").ap, [20, 18, 16]);

  // Призрачный Рыцарь: Титаническое Голополе — опция R:5, а не встроенная черта; Рассеивающий Щит 1–40
  const wk = veh("Призрачный Рыцарь");
  assert.equal(wk.traits.includes("Titanic Eldar Holofield"), false);
  assert.ok(wk.options.some(o => o.name === "Титаническое Голополе Эльдар" && o.rarity === 5));
  assert.match(wk.options.find(o => o.name === "Рассеивающий Щит").text, /1–40/);

  // Автоматика: глобальное правило пилота даёт swerveReroll, но НЕ даёт extraSwerveReaction (только Техника/Война Небес!)
  const walkerSpec = VEHICLE_LIBRARY.find(v => v.name === "Боевой Шагоход");
  const walkerActor = {
    id: "veh_ww_1", name: walkerSpec.name, type: "vehicle",
    system: structuredClone(walkerSpec.system), items: []
  };
  prepareVehicleData(walkerActor);
  assert.equal(walkerActor.system.derived.swerveReroll, true, "Глобальное правило даёт переброс Виража");
  assert.equal(walkerActor.system.derived.extraSwerveReaction, false, "Без Техники/Войны Небес доп. реакции на Вираж нет");
  assert.equal(walkerActor.system.derived.deflector, 35, "Энергополе Шагохода усилено до 1–35");

  // Автоматика: Титаническое Голополе Эльдар даёт Size −3 (а обычное Голополе — Size −2)
  const cobraSpec = VEHICLE_LIBRARY.find(v => v.name === "Кобра");
  const cobraActor = {
    id: "veh_cobra_1", name: cobraSpec.name, type: "vehicle",
    system: structuredClone(cobraSpec.system), items: []
  };
  prepareVehicleData(cobraActor);
  assert.equal(cobraActor.system.derived.sizeModHit, -3, "Титаническое Голополе снижает Размер цели на −3");
  const cobraMods = vehicleTargetAttackMods(cobraActor, { isMelee: false, isPointBlank: false });
  assert.equal(cobraMods.sizeDelta, -3);

  // Автоматика: Полихроматический Камуфляж Пустотного Ткача Арлекинов даёт памятку
  const vwSpec = VEHICLE_LIBRARY.find(v => v.name === "Пустотный Ткач Арлекинов");
  const vwActor = {
    id: "veh_vw_1", name: vwSpec.name, type: "vehicle",
    system: structuredClone(vwSpec.system), items: []
  };
  prepareVehicleData(vwActor);
  const vwMods = vehicleTargetAttackMods(vwActor, { isMelee: false, isPointBlank: false });
  assert.ok(vwMods.notes.some(n => /Полихроматический Камуфляж/i.test(n)));

  // Обновлённые орудия и новое снаряжение
  assert.equal(wpn("Warp Cannon / Варп Пушка").system.range, 500);
  assert.equal(wpn("Warp Cannon / Варп Пушка").system.weaponProps.some(p => p.key === "eldarAccurate"), false);
  assert.equal(wpn("Fire Prism Cannon / Пушка Огненной Призмы").system.damage, "5d10+20");
  assert.equal(wpn("Fire Prism Cannon / Пушка Огненной Призмы").system.penetration, 20);
  assert.equal(wpn("Maelstrom Laser / Лазер Мальстрем").system.range, 1500);
  assert.equal(wpn("Maelstrom Laser / Лазер Мальстрем").system.damage, "6d10+20");
  assert.equal(wpn("Scythevane / Огромные Косы").system.damage, "2d10+10");
  assert.equal(wpn("Scythevane / Огромные Косы").system.penetration, 0);
  assert.equal(wpn("Void Lance / Пустотное Копье").system.damage, "2d10+20");
  assert.equal(wpn("Knight Lance / Рыцарская Пика (Эльдарский Рыцарь)").system.damage, "5d10+25");
  assert.ok(wpn("Revenant Sonic Lance / Звуковое Копье Ревенанта").system.weaponProps.some(p => p.key === "blast" && p.rating === 5));
  assert.equal(wpn("Revenant Sonic Lance / Звуковое Копье Ревенанта").system.weaponProps.some(p => p.key === "spray"), false);
  assert.equal(wpn("Cloudburst Missile Launcher / Ракетница “Ливень”").system.damageType, "energy");
  assert.equal(wpn("Phantom Hand / Рука Фантома").system.range, 10);

  assert.ok(gear("Аспектная Модификация"), "Новая модификация Аспектная Модификация добавлена");
  assert.equal(gear("Титаническое Голополе Эльдар")?.system.effects.sizeModHit, -3);
  assert.equal(gear("Разведчик")?.system.availability, 1);
  assert.equal(gear("Разведчик")?.system.effects.apFront, 0);
  assert.equal(gear("Огненные Рыцари")?.system.effects.apAll, -5);
  assert.equal(gear("Огненные Рыцари")?.system.effects.structureMod, -10);
  assert.equal(gear("Небесная Колесница")?.system.effects.sizeMod, 1);
  assert.equal(gear("Рассеивающий Щит")?.system.effects.deflector, 40);
});
