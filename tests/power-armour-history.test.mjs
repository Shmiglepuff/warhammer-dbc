// tests/power-armour-history.test.mjs
// Комплексные тесты хоумрулов «Адептус Тяпляпус»:
//  1. «Снятый шлем» (hrHelmetlessPowerArmour)
//  2. «Особенности силовой брони Астартес» (hrPowerArmourHistories, 3 таблицы × 25 записей)

import test from "node:test";
import assert from "node:assert/strict";

import {
  ARMOUR_HISTORY_TABLE_ROLL,
  ARMOUR_HISTORY_TABLES,
  shiftHistoryRoll,
  isHelmetOffEffective,
  isHelmetModSuppressed,
  resolveArmorHistories,
  resolveActorPowerArmour
} from "../module/constants/power-armour-history.mjs";
import {
  powerArmourTestModProvider,
  powerArmourAttackCtxProvider,
  powerArmourRollFxProvider,
  powerArmourFearMods,
  isPowerArmourFearless
} from "../module/combat/power-armour.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { initiativePlan } from "../module/combat/initiative.mjs";
import { resolveRiskCap, powerArmourCohesionMod } from "../module/constants/command.mjs";
import { hasDarkSightUniversal } from "../module/automation/rules/talent-pack.mjs";
import { getInstalledArmorMods } from "../module/combat/armor-mods.mjs";
import { HOUSERULE_KEYS } from "../module/helpers/houserules.mjs";

const NS = "warhammer-dbc";

function withSettings(map, fn) {
  const prevGame = globalThis.game;
  const store = new Map(Object.entries(map).map(([k, v]) => [`${NS}.${k}`, v]));
  globalThis.game = {
    settings: {
      settings: store,
      get(ns, key) { return store.get(`${ns}.${key}`); }
    }
  };
  try {
    return fn();
  } finally {
    globalThis.game = prevGame;
  }
}

function makeChars(overrides = {}) {
  const keys = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
  const out = {};
  for (const k of keys) {
    out[k] = { base: 40, advance: 0, improvement: 0, supernatural: 0, cost: 0, ...(overrides[k] || {}) };
  }
  return out;
}

function makePowerArmor(overrides = {}) {
  return {
    id: "pa1",
    type: "armor",
    name: "Силовая Броня Легиона Mk IV",
    system: {
      armorType: "power",
      equipped: true,
      head: 8,
      body: 10,
      leftArm: 8,
      rightArm: 8,
      leftLeg: 8,
      rightLeg: 8,
      visorAP: 2,
      strengthBonus: 20,
      unS: 0,
      maxAgility: 0,
      properties: ["sealed", "autoSenses"],
      helmetOff: false,
      armourHistories: [],
      pristineSoiled: false,
      reconstructedMods: [],
      chosenGod: "",
      heroTrance: false,
      unknownRoll: 0,
      retreatCount: 0,
      ...overrides
    }
  };
}

function makeMarine({ armor = makePowerArmor(), extraItems = [], alignment = "heretic", patronGod = "khorne" } = {}) {
  return {
    type: "character",
    name: "Брат Варион",
    _source: { system: { wounds: { max: 22 }, fate: { max: 3 } } },
    system: {
      race: "astartes",
      alignment,
      patronGod,
      size: 0,
      characteristics: makeChars(),
      wounds: { value: 22, max: 22 },
      fatigue: { value: 0, max: 0 },
      cognition: { value: 0, max: 0, regen: 0 },
      energy: { value: 0, max: 0 },
      fate: { value: 3, max: 3 },
      corruption: { value: 0, limit: 100 },
      insanity: { value: 0 },
      skills: {},
      groupSkills: {}
    },
    items: [armor, ...extraItems]
  };
}

test("1. ARMOUR_HISTORY_TABLES: 3 таблицы (10 + 8 + 7 = 25 записей), непрерывное покрытие 1..10 и круговой сдвиг 1↔10", () => {
  assert.equal(ARMOUR_HISTORY_TABLE_ROLL.length, 5);
  const expectedCounts = { history: 10, scars: 8, legend: 7 };
  let total = 0;
  for (const [k, count] of Object.entries(expectedCounts)) {
    const table = ARMOUR_HISTORY_TABLES[k];
    assert.ok(table, `Таблица ${k}`);
    assert.equal(table.entries.length, count, `Таблица ${k} должна содержать ${count} записей`);
    total += table.entries.length;
    for (let r = 1; r <= 10; r++) {
      const hits = table.entries.filter(e => r >= e.min && r <= e.max);
      assert.equal(hits.length, 1, `Таблица ${k}: бросок d10=${r} должен попадать ровно в 1 запись`);
    }
  }
  assert.equal(total, 25);

  // Круговой сдвиг на ±ceil(Inf.b / 2)
  // Inf.b = 3 → maxShift = 2
  assert.equal(shiftHistoryRoll(1, 3, -1), 10);
  assert.equal(shiftHistoryRoll(1, 3, -2), 9);
  assert.equal(shiftHistoryRoll(1, 3, -5), 9, "кламп до −2");
  assert.equal(shiftHistoryRoll(10, 3, +1), 1);
  assert.equal(shiftHistoryRoll(10, 3, +2), 2);
  assert.equal(shiftHistoryRoll(10, 3, +4), 2, "кламп до +2");
  // Inf.b = 5 → maxShift = 3
  assert.equal(shiftHistoryRoll(9, 5, +3), 2);
  assert.equal(shiftHistoryRoll(2, 5, -3), 9);
});

test("2. «Снятый шлем» строго закрыт настройкой hrHelmetlessPowerArmour (OFF = нулевой эффект, ON = полная механика без мутации доспеха)", () => {
  const helmetMod = {
    id: "m_helm",
    type: "armorMod",
    name: "Прейсенс-Визор",
    system: {
      installedOn: "pa1",
      modGroup: "helmet",
      effects: { apHead: 2, charValueBonuses: [{ stat: "per", value: 10 }] }
    }
  };
  const torsoMod = {
    id: "m_body",
    type: "armorMod",
    name: "Керамитовые Плиты",
    system: {
      installedOn: "pa1",
      modGroup: "body",
      effects: { apBody: 2 }
    }
  };
  const armor = makePowerArmor({ helmetOff: true });
  const marine = makeMarine({ armor, extraItems: [helmetMod, torsoMod] });

  // Хоумрул ВЫКЛЮЧЕН → всё работает как обычный шлем
  withSettings({ [HOUSERULE_KEYS.helmetless]: false }, () => {
    assert.equal(isHelmetOffEffective(armor), false);
    assert.equal(isHelmetModSuppressed(armor, helmetMod), false);
    assert.equal(getInstalledArmorMods(marine, armor).length, 2);

    prepareCharacterData(marine);
    assert.equal(marine.system.absorption.armorOnly.head, 10, "head 8 + mod 2");
    assert.equal(marine.system.armorQualityMods.visorAP, 2, "visorAP 2 активен при надетом шлеме");
    assert.equal(marine.system.absorption.armorOnly.body, 12, "body 10 + mod 2");
    assert.equal(marine.system.characteristics.per.total, 50, "мод шлема +10 Per активен");
    assert.equal(hasDarkSightUniversal(marine), true, "Авточувства дают Dark Sight");
    assert.equal(powerArmourTestModProvider(marine, { charKey: "fel" }).length, 0);
    assert.equal(resolveRiskCap(marine, { risk: 2 }).effectiveRisk, 2);
  });

  // Хоумрул ВКЛЮЧЕН + шлем снят
  withSettings({ [HOUSERULE_KEYS.helmetless]: true }, () => {
    assert.equal(isHelmetOffEffective(armor), true);
    assert.equal(isHelmetModSuppressed(armor, helmetMod), true);
    assert.equal(isHelmetModSuppressed(armor, torsoMod), false);
    assert.equal(getInstalledArmorMods(marine, armor).length, 1, "мод шлема отфильтрован, корпусной остался");

    prepareCharacterData(marine);
    assert.equal(marine.system.absorption.armorOnly.head, 0, "0 AP брони на голове");
    assert.equal(marine.system.armorQualityMods.visorAP, 0, "visorAP обнулён при снятом шлеме");
    assert.equal(marine.system.absorption.armorOnly.body, 12, "корпусной AP и мод не тронуты");
    assert.equal(marine.system.characteristics.per.total, 40, "мод шлема +10 Per подавлен");
    assert.equal(hasDarkSightUniversal(marine), true, "Оккулоб Астартес продолжает давать Dark Sight даже без шлема");

    // Канонические поля доспеха не мутированы!
    assert.equal(armor.system.head, 8);
    assert.equal(armor.system.visorAP, 2);
    assert.ok(armor.system.properties.includes("sealed"));

    // Смертный (без Оккулоба) в силовой броне с Прейсенс-Визором теряет Dark Sight при снятом шлеме
    const humanInPA = {
      ...makeMarine({ armor, extraItems: [helmetMod] }),
      system: { ...makeMarine({ armor, extraItems: [helmetMod] }).system, race: "human" }
    };
    assert.equal(hasDarkSightUniversal(humanInPA), false, "У человека без Оккулоба авточувства/визор шлема отключены");
    const humanWithHelm = {
      ...humanInPA,
      items: [{ ...armor, system: { ...armor.system, helmetOff: false } }, helmetMod]
    };
    assert.equal(hasDarkSightUniversal(humanWithHelm), true, "В шлеме Прейсенс-Визор даёт Dark Sight");

    // +5 авто на тесты Fellowship
    const felMods = powerArmourTestModProvider(marine, { charKey: "fel" });
    assert.equal(felMods.length, 1);
    assert.equal(felMods[0].mod, 5);
    assert.equal(felMods[0].auto, true);

    // +1 к Риску только при базовом Риск >= 2
    assert.equal(resolveRiskCap(marine, { risk: 1 }).effectiveRisk, 1, "Риск 1 не повышается");
    const risk2 = resolveRiskCap(marine, { risk: 2 });
    assert.equal(risk2.effectiveRisk, 3, "Риск 2 → 3");
    assert.ok(risk2.notes.some(n => /Снятый шлем/i.test(n)));
  });
});

test("3. «Особенности силовой брони» закрыты настройкой hrPowerArmourHistories и корректно считают все 3 таблицы", () => {
  const armor = makePowerArmor({
    armourHistories: [
      { id: "let_foe_know", table: "history", roll: 1 },
      { id: "fury_of_lightning", table: "history", roll: 5 },
      { id: "relish_in_death", table: "history", roll: 4 },
      { id: "thy_strength_be_legend", table: "history", roll: 6 },
      { id: "lead_from_front", table: "history", roll: 8 },
      { id: "under_gods_gaze", table: "history", roll: 10 }
    ],
    chosenGod: "khorne"
  });
  const marine = makeMarine({ armor, alignment: "heretic", patronGod: "khorne" });

  // OFF → всё по нулям
  withSettings({ [HOUSERULE_KEYS.armourHistories]: false }, () => {
    const res = resolveArmorHistories(marine, armor);
    assert.equal(res.active, false);
    assert.equal(res.initMod, 0);
    assert.equal(res.apAll, 0);
    assert.equal(powerArmourCohesionMod([marine]).total, 0);
  });

  // ON → агрегированные бонусы + отсутствие двойного счёта в initiativePlan
  withSettings({ [HOUSERULE_KEYS.armourHistories]: true }, () => {
    const res = resolveArmorHistories(marine, armor);
    assert.equal(res.active, true);
    assert.equal(res.skillMods.stealth, -20);
    assert.equal(res.skillMods.command, 10);
    assert.equal(res.charValueBonus.ag, 5);
    assert.equal(res.charValueBonus.s, 10);
    assert.equal(res.initMod, 1);
    assert.equal(res.critDamageBonus, 2);
    assert.equal(res.hordeMagBonus, 1);
    assert.equal(res.cohesionMod, 15);
    assert.equal(res.apAll, 1, "Под взглядом богов (Кхорн совпадает)");

    prepareCharacterData(marine);
    assert.equal(marine.system.characteristics.s.total, 70, "40 base + 20 PA + 10 Легенда");
    assert.equal(marine.system.characteristics.ag.total, 45, "40 base + 5 Ярость молнии");
    assert.equal(marine.system.absorption.armorOnly.body, 11, "10 + 1 Под взглядом богов");
    assert.equal(marine.system.initiative, 5, "A.b 4 + 1 Ярость молнии");

    const plan = initiativePlan(marine);
    assert.equal(plan.bonus, 5, "initiativePlan не дублирует initMod от брони");

    // Roll FX provider: Наслаждение смертью +2 к криту
    const rollFx = powerArmourRollFxProvider({ actor: marine });
    assert.equal(rollFx[0].critBonus, 2);

    // Слаженность отряда складывается между разными бойцами
    const marine2 = makeMarine({ armor: makePowerArmor({ armourHistories: [{ id: "lead_from_front", table: "history", roll: 8 }] }) });
    marine2.id = "m2";
    marine.id = "m1";
    assert.equal(powerArmourCohesionMod([marine, marine2]).total, 30);

    // Канонические поля брони не мутированы
    assert.equal(armor.system.body, 10);
    assert.equal(armor.system.strengthBonus, 20);
  });
});

test("4. Состояния таблиц «Шрамы войны» и «Легенда»: Первозданный, Восстановленный, Боевые трофеи, Непобедимый, Дух героя, Неизвестное происхождение", () => {
  // Твоя рука да станет бичом: -5 BS пропадает при снятом шлеме
  const scourgeArmor = makePowerArmor({
    helmetOff: true,
    armourHistories: [{ id: "thy_hand_be_scourge", table: "history", roll: 3 }]
  });
  const scourgeWithHelm = resolveArmorHistories(null, scourgeArmor, { enabled: true, helmetOff: false });
  const scourgeNoHelm = resolveArmorHistories(null, scourgeArmor, { enabled: true, helmetOff: true });
  assert.equal(scourgeWithHelm.charValueBonus.ws, 5);
  assert.equal(scourgeWithHelm.charValueBonus.bs, -5);
  assert.equal(scourgeNoHelm.charValueBonus.bs, 0, "штраф −5 BS действует только в шлеме");

  // Первозданный: чистый (+1 AP) vs запятнанный (-3 Инициатива)
  const pristineClean = makePowerArmor({ armourHistories: [{ id: "pristine", table: "scars", roll: 10 }], pristineSoiled: false });
  const pristineDirty = makePowerArmor({ armourHistories: [{ id: "pristine", table: "scars", roll: 10 }], pristineSoiled: true });
  assert.equal(resolveArmorHistories(null, pristineClean, { enabled: true }).apAll, 1);
  assert.equal(resolveArmorHistories(null, pristineDirty, { enabled: true }).apAll, 0);
  assert.equal(resolveArmorHistories(null, pristineDirty, { enabled: true }).initMod, -3);

  // Уничтоженный и восстановленный (1d10×4 зоны)
  const reconArmor = makePowerArmor({
    armourHistories: [{ id: "destroyed_and_reconstructed", table: "scars", roll: 6 }],
    reconstructedMods: [
      { zone: "head", roll: 2 },  // 1-3 => -1
      { zone: "body", roll: 9 },  // 8-10 => +1
      { zone: "arms", roll: 5 },  // 4-7 => 0
      { zone: "legs", roll: 10 }  // 8-10 => +1
    ]
  });
  const reconRes = resolveArmorHistories(null, reconArmor, { enabled: true });
  assert.deepEqual(reconRes.apZones, { head: -1, body: 1, arms: 0, legs: 1 });

  // Боевые трофеи + Непобедимый + Дух героя (Fearless) + Неизвестное происхождение (1d5)
  const legendArmor = makePowerArmor({
    armourHistories: [
      { id: "battle_trophies", table: "scars", roll: 3 },
      { id: "blood_of_enemy", table: "scars", roll: 1 },
      { id: "unvanquished", table: "legend", roll: 5 },
      { id: "heros_spirit", table: "legend", roll: 8, tranceMode: "fearless" },
      { id: "unknown_origin", table: "legend", roll: 10 }
    ],
    retreatCount: 3,
    heroTrance: true,
    unknownRoll: 5 // -10 A
  });
  const legendMarine = makeMarine({ armor: legendArmor });

  withSettings({ [HOUSERULE_KEYS.armourHistories]: true }, () => {
    const agg = resolveActorPowerArmour(legendMarine);
    assert.equal(agg.fearRating, 1);
    assert.equal(agg.fearResistMod, 7, "Непобедимый: 10 − 3 отступления = +7");
    assert.equal(agg.pinningResistMod, 7);
    assert.equal(agg.cohesionMod, -10);
    assert.equal(agg.fearless, true, "Дух героя в режиме fearless (через LooseBooleanField + tranceMode)");
    assert.equal(agg.charValueBonus.ag, -10, "Неизвестное происхождение roll 5 → −10 A");

    assert.equal(isPowerArmourFearless(legendMarine), true);
    const fearMods = powerArmourFearMods(legendMarine);
    assert.equal(fearMods.reduce((s, m) => s + (m.auto ? m.mod : 0), 0), 7);

    const atkRes = { hit: [] };
    powerArmourAttackCtxProvider(legendMarine, null, {}, atkRes);
    assert.ok(atkRes.hit.some(t => t.mod === 5 && /Боевые трофеи/i.test(t.label)));
  });
});
