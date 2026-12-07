// tests/houserules-astartes.test.mjs
// Тесты включаемого хоумрула усиления Астартес (+1 Реакция, +2 Unnatural Ag, +4 Инициатива, +5 Ран)
// и его интеграции в настройки кампании, derived-статы, инициативу и трекер реакций.

import test from "node:test";
import assert from "node:assert/strict";

import {
  HOUSERULE_KEYS,
  isAstartesActor,
  getAstartesHouseruleMods,
  isDivinationsEnabled,
  isHelmetlessEnabled,
  isPowerArmourHistoriesEnabled
} from "../module/helpers/houserules.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { unnaturalRating } from "../module/helpers/test.mjs";
import { initiativePlan } from "../module/combat/initiative.mjs";
import { calcDetailedReactions } from "../module/automation/combat/reaction-tracker.mjs";
import { calcOwnerReactions } from "../module/automation/apps/minion-manager.mjs";
import {
  SETTING_ITEMS,
  SETTING_MAP,
  SETTINGS_PRESETS,
  filterSettings
} from "../module/apps/settings/schema.mjs";

const NS = "warhammer-dbc";

function withSettings(map, fn) {
  const prevGame = globalThis.game;
  const store = new Map(Object.entries(map).map(([k, v]) => [`${NS}.${k}`, v]));
  globalThis.game = {
    settings: {
      settings: store,
      get(ns, key) {
        const full = `${ns}.${key}`;
        if (!store.has(full)) return undefined;
        return store.get(full);
      }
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

function makeActor({ race = "astartes", type = "character", baseWounds = 20, traits = [], agBase = 40, agSuper = 0 } = {}) {
  return {
    type,
    name: `Тест-${race}`,
    _source: {
      system: {
        wounds: { max: baseWounds, value: baseWounds },
        fate: { max: 3 }
      }
    },
    system: {
      race,
      alignment: "loyalist",
      size: 0,
      characteristics: makeChars({ ag: { base: agBase, supernatural: agSuper } }),
      wounds: { value: baseWounds, max: baseWounds },
      fatigue: { value: 0, max: 0 },
      cognition: { value: 0, max: 0, regen: 0 },
      energy: { value: 0, max: 0 },
      fate: { value: 3, max: 3 },
      corruption: { value: 0, limit: 100 },
      insanity: { value: 0 },
      skills: {},
      groupSkills: {}
    },
    items: traits
  };
}

test("1. isAstartesActor включает только character с race === 'astartes' и исключает Кустодиев, людей, демонов и технику", () => {
  assert.equal(isAstartesActor({ type: "character", system: { race: "astartes" } }), true);
  assert.equal(isAstartesActor({ type: "character", system: { race: "astartes", subrace: "primaris" } }), true);
  assert.equal(isAstartesActor({ type: "character", system: { race: "astartes", subrace: "greyKnight" } }), true);
  assert.equal(isAstartesActor({ system: { race: "astartes" } }), true); // default character

  assert.equal(isAstartesActor({ type: "character", system: { race: "custodes" } }), false);
  assert.equal(isAstartesActor({ type: "character", system: { race: "human" } }), false);
  assert.equal(isAstartesActor({ type: "character", system: { race: "azuriane" } }), false);
  assert.equal(isAstartesActor({ type: "daemon", system: { race: "astartes" } }), false);
  assert.equal(isAstartesActor({ type: "demonPrince", system: { race: "astartes" } }), false);
  assert.equal(isAstartesActor({ type: "horde", system: { race: "astartes" } }), false);
  assert.equal(isAstartesActor({ type: "vehicle", system: { race: "astartes" } }), false);
  assert.equal(isAstartesActor(null), false);
});

test("2. Все 7 хоумрулов по умолчанию выключены (false) и гранулярно включаются по отдельности", () => {
  const astartes = makeActor({ race: "astartes" });
  const human = makeActor({ race: "human" });

  withSettings({}, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), {
      active: false, reactions: 0, unAg: 0, init: 0, wounds: 0
    });
    assert.equal(isDivinationsEnabled(), false);
    assert.equal(isHelmetlessEnabled(), false);
    assert.equal(isPowerArmourHistoriesEnabled(), false);
  });

  // Каждый из 4 тумблеров Астартес работает независимо
  withSettings({ [HOUSERULE_KEYS.astartesReaction]: true }, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), { active: true, reactions: 1, unAg: 0, init: 0, wounds: 0 });
    assert.deepEqual(getAstartesHouseruleMods(human), { active: false, reactions: 0, unAg: 0, init: 0, wounds: 0 });
  });
  withSettings({ [HOUSERULE_KEYS.astartesUnAg]: true }, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), { active: true, reactions: 0, unAg: 2, init: 0, wounds: 0 });
  });
  withSettings({ [HOUSERULE_KEYS.astartesInit]: true }, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), { active: true, reactions: 0, unAg: 0, init: 4, wounds: 0 });
  });
  withSettings({ [HOUSERULE_KEYS.astartesWounds]: true }, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), { active: true, reactions: 0, unAg: 0, init: 0, wounds: 5 });
  });
  withSettings({
    [HOUSERULE_KEYS.astartesReaction]: true,
    [HOUSERULE_KEYS.astartesUnAg]: true,
    [HOUSERULE_KEYS.astartesInit]: true,
    [HOUSERULE_KEYS.astartesWounds]: true
  }, () => {
    assert.deepEqual(getAstartesHouseruleMods(astartes), { active: true, reactions: 1, unAg: 2, init: 4, wounds: 5 });
  });
});

test("3. prepareCharacterData: +2 Unnatural Ag, +4 Init и +5 Wounds идемпотентны, не мутируют _source/supernatural и откатываются при выключении", () => {
  const actor = makeActor({
    race: "astartes",
    baseWounds: 22,
    agBase: 40,
    agSuper: 1,
    traits: [
      { id: "t_w", type: "trait", name: "Крепкий", system: { effects: { woundsBonus: 2 } } }
    ]
  });

  // Всё выключено
  withSettings({}, () => {
    prepareCharacterData(actor);
    assert.equal(actor.system.characteristics.ag.bonus, 5); // 4 + 1 supernatural
    assert.equal(actor.system.characteristics.ag.supernatural, 1);
    assert.equal(actor.system.movement.halfMove, 5);
    assert.equal(actor.system.initiative, 5);
    assert.equal(actor.system.wounds.max, 24); // 22 + 2 trait
    assert.equal(actor.system.houseruleWoundsBonus, 0);
  });

  // Все 4 тумблера включены
  const allOn = {
    [HOUSERULE_KEYS.astartesReaction]: true,
    [HOUSERULE_KEYS.astartesUnAg]: true,
    [HOUSERULE_KEYS.astartesInit]: true,
    [HOUSERULE_KEYS.astartesWounds]: true
  };
  withSettings(allOn, () => {
    prepareCharacterData(actor);
    assert.equal(actor.system.characteristics.ag.bonus, 7); // 4 + 1 super + 2 hrUnAg
    assert.equal(actor.system.characteristics.ag.supernatural, 1, "ag.supernatural не перезаписывается");
    assert.equal(unnaturalRating(actor, "ag"), 3, "unnaturalRating(ag) = 1 super + 2 hrUnAg");
    assert.equal(actor.system.movement.halfMove, 7, "+2 к скорости от Unnatural Ag");
    assert.equal(actor.system.initiative, 11, "A.b (7) + Init hr (+4)");
    assert.equal(actor.system.wounds.max, 29, "22 (_source) + 2 (trait) + 5 (hrWounds)");
    assert.equal(actor._source.system.wounds.max, 22, "_source.wounds.max не мутирован");

    // Идемпотентность при повторном вызове prepareCharacterData
    prepareCharacterData(actor);
    assert.equal(actor.system.wounds.max, 29, "повторный prepareCharacterData не удваивает +5 Ран");
    assert.equal(actor.system.initiative, 11, "повторный prepareCharacterData не удваивает Инициативу");
    assert.equal(actor.system.characteristics.ag.bonus, 7);
  });

  // Откат при выключении
  withSettings({}, () => {
    prepareCharacterData(actor);
    assert.equal(actor.system.characteristics.ag.bonus, 5);
    assert.equal(actor.system.movement.halfMove, 5);
    assert.equal(actor.system.initiative, 5);
    assert.equal(actor.system.wounds.max, 24);
  });

  // Кустодий не получает бонусов Астартес даже при включённых хоумрулах
  const custodes = makeActor({ race: "custodes", baseWounds: 30, agBase: 50 });
  withSettings(allOn, () => {
    prepareCharacterData(custodes);
    assert.equal(custodes.system.characteristics.ag.bonus, 5);
    assert.equal(custodes.system.initiative, 5);
    assert.equal(custodes.system.wounds.max, 30);
  });
});

test("4. calcDetailedReactions, calcOwnerReactions и initiativePlan корректно учитывают хоумрул Астартес без двойного счёта", () => {
  const astartes = makeActor({ race: "astartes", agBase: 40 });
  const human = makeActor({ race: "human", agBase: 40 });

  withSettings({}, () => {
    prepareCharacterData(astartes);
    prepareCharacterData(human);
    assert.equal(calcDetailedReactions(astartes).total, 1);
    assert.equal(calcOwnerReactions(astartes), 1);
    assert.equal(calcDetailedReactions(human).total, 1);

    const planOff = initiativePlan(astartes);
    assert.equal(planOff.bonus, 4);
    assert.equal(planOff.parts.some(b => /Астартес/i.test(b)), false);
  });

  withSettings({
    [HOUSERULE_KEYS.astartesReaction]: true,
    [HOUSERULE_KEYS.astartesUnAg]: true,
    [HOUSERULE_KEYS.astartesInit]: true
  }, () => {
    prepareCharacterData(astartes);
    prepareCharacterData(human);
    assert.equal(calcDetailedReactions(astartes).total, 2);
    assert.equal(calcOwnerReactions(astartes), 2);
    assert.equal(calcDetailedReactions(human).total, 1);

    const planOn = initiativePlan(astartes);
    assert.equal(planOn.bonus, 10, "A.b 6 (4+2 UnAg) + 4 hrInit = 10 без двойного счёта");
    assert.ok(planOn.parts.some(b => b.includes("Астартес (хоумрул) +4")));

    const humanPlan = initiativePlan(human);
    assert.equal(humanPlan.bonus, 4);
  });
});

test("5. Все 7 хоумрулов присутствуют в Settings Hub (scope=world, default=false, requiresReload=false) и не конфликтуют с фильтром 'жаба'", () => {
  for (const key of Object.values(HOUSERULE_KEYS)) {
    const item = SETTING_MAP[key];
    assert.ok(item, `Настройка ${key} должна быть в SETTING_MAP`);
    assert.equal(item.scope, "world");
    assert.equal(item.default, false);
    assert.equal(Boolean(item.requiresReload), false);
    assert.equal(item.section, "rules");
  }
  assert.ok(Array.isArray(SETTINGS_PRESETS.houserules) && SETTINGS_PRESETS.houserules.length >= 3);
  const defaults = Object.fromEntries(SETTING_ITEMS.map(i => [i.key, i.default]));
  assert.equal(filterSettings(defaults, { query: "жаба" }).length, 5);
});
