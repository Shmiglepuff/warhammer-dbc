// tests/ux-night-nexus-init-wheel.test.mjs
// Проверка 5 доработок UX:
//  1) Вкладка НОЧЬ (чистая круглая эмблема без обрезки, цельная пилюля Прозвища)
//  2) Ручное изменение Инициативы и сдвиг порядка хода в трекере боя
//  3) Колесо действий: массовые «В бой», «Скрыть/Показать» и «Цель» для выделенных токенов
//  4) Нексус Сцен: Завеса/Среда/Тьма на подгруппах + 1-клик Террор по сценам + визуальная шкала Страха
//  5) Все новые опции зарегистрированы и выключаются в пульте настроек Warhammer DBC.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { computeNudgeInitiative } from "../module/combat/tracker.mjs";
import {
  resolveBatchTokens,
  batchToggleCombat,
  batchToggleHidden,
  batchToggleTarget
} from "../module/apps/action-wheel/sectors-units.mjs";
import {
  normalizeNightTerror,
  resolveVeilContainer,
  resolveEnvContainer,
  primarySubgroupForScene
} from "../module/constants/scene-nexus.mjs";
import { applyNightToScenes } from "../module/nightlords/core.mjs";
import { shouldShowFearHud } from "../module/nightlords/widget.mjs";
import { SETTING_MAP } from "../module/apps/settings/schema.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("Вкладка НОЧЬ: герб в шапке не обрезается белой полосой и пилюля Прозвища цельная", () => {
  const rtCss = fs.readFileSync(path.join(ROOT, "styles/themes/rogue-trader.css"), "utf8");
  const nlCss = fs.readFileSync(path.join(ROOT, "styles/nightlords.css"), "utf8");
  assert.doesNotMatch(rtCss, /\.nlt-mark img[\s\S]{0,200}#ede4ce/);
  assert.match(rtCss, /\.nlt-mark img[\s\S]{0,200}border-radius:\s*50%/);
  assert.match(nlCss, /\.nlt-mark\s*\{[^}]*overflow:\s*hidden/);
  assert.match(nlCss, /\.nlt-title\s*\{[^}]*border-radius:\s*12px/);
  assert.match(nlCss, /\.nlt-title input\s*\{[^}]*border:\s*0\s*!important/);
});

test("Трекер боя: computeNudgeInitiative корректно сдвигает бойца вверх/вниз в порядке хода", () => {
  const turns = [
    { id: "a", initiative: 18 },
    { id: "b", initiative: 14 },
    { id: "c", initiative: 10 },
    { id: "d", initiative: 10 }
  ];
  // Поднять 'c' выше 'b' → между 18 и 14 = 16
  assert.equal(computeNudgeInitiative(turns, "c", -1), 16);
  // Поднять 'a' (уже первый) → +1 = 19
  assert.equal(computeNudgeInitiative(turns, "a", -1), 19);
  // Опустить 'a' ниже 'b' → между 14 и 10 = 12
  assert.equal(computeNudgeInitiative(turns, "a", 1), 12);
  // Опустить 'd' (уже последний) → -1 = 9
  assert.equal(computeNudgeInitiative(turns, "d", 1), 9);
  // Поднять 'd' выше равного 'c' (между 14 и 10 → 12)
  assert.equal(computeNudgeInitiative(turns, "d", -1), 12);
});

test("Колесо действий: массовые «В бой», «Скрыть/Показать» и «Цель» работают на все выделенные токены", async () => {
  const mkTok = (id, { inCombat = false, hidden = false, isTargeted = false, scene } = {}) => {
    const t = {
      id,
      inCombat,
      isTargeted,
      targetCalls: [],
      document: {
        id,
        inCombat,
        hidden,
        parent: scene,
        async toggleCombatant() {
          this.inCombat = !this.inCombat;
          t.inCombat = this.inCombat;
        },
        async update(patch) {
          if ("hidden" in patch) this.hidden = patch.hidden;
        }
      },
      setTarget(val, opts) {
        this.isTargeted = val;
        this.targetCalls.push({ val, opts });
      }
    };
    return t;
  };

  const sceneUpdates = [];
  const fakeScene = {
    async updateEmbeddedDocuments(type, updates) {
      sceneUpdates.push({ type, updates });
      for (const u of updates) {
        const hit = tokens.find(x => x.id === u._id);
        if (hit && "hidden" in u) hit.document.hidden = u.hidden;
      }
    }
  };
  const t1 = mkTok("t1", { inCombat: true, hidden: false, scene: fakeScene });
  const t2 = mkTok("t2", { inCombat: false, hidden: true, scene: fakeScene });
  const t3 = mkTok("t3", { inCombat: false, hidden: false, scene: fakeScene });
  const tokens = [t1, t2, t3];

  // Если настройка выключена или выделен 1 токен — работаем только с одним
  assert.deepEqual(resolveBatchTokens(t1, tokens, false), [t1]);
  assert.deepEqual(resolveBatchTokens(t1, [t2, t3], true), [t1]);
  // Если выделены все 3 и настройка включена — возвращаем все 3
  assert.deepEqual(resolveBatchTokens(t1, tokens, true), tokens);

  // В бой: 1 уже в бою, 2 нет → добавляем оставшихся (все 3 в бою), повторно → убираем всех 3
  const prevConfig = globalThis.CONFIG;
  try {
    globalThis.CONFIG = {};
    await batchToggleCombat(tokens);
    assert.deepEqual(tokens.map(t => t.document.inCombat), [true, true, true]);
    await batchToggleCombat(tokens);
    assert.deepEqual(tokens.map(t => t.document.inCombat), [false, false, false]);
  } finally {
    globalThis.CONFIG = prevConfig;
  }

  // Скрыть: не все скрыты → скрываем всех 3 одним вызовом updateEmbeddedDocuments; повторно → показываем всех 3
  await batchToggleHidden(tokens);
  assert.equal(sceneUpdates.length, 1);
  assert.deepEqual(tokens.map(t => t.document.hidden), [true, true, true]);
  await batchToggleHidden(tokens);
  assert.deepEqual(tokens.map(t => t.document.hidden), [false, false, false]);

  // Цель: отмечает всех 3 с корректным groupSelection
  batchToggleTarget(tokens);
  assert.deepEqual(tokens.map(t => t.isTargeted), [true, true, true]);
  assert.equal(t1.targetCalls[0].opts.groupSelection, true);
  assert.equal(t3.targetCalls[0].opts.groupSelection, false);
});

test("Нексус Сцен: подгруппы переопределяют Завесу/Среду, а applyNightToScenes массово применяет Тьму и Террор", async () => {
  const prevGame = globalThis.game;
  const settingsMap = new Map();
  const scenesMap = new Map();
  const makeScene = (id, name) => {
    const flags = {};
    const updates = [];
    return {
      id, name, updates,
      getFlag(_ns, key) { return flags[key]; },
      async setFlag(_ns, key, val) { flags[key] = val; },
      async unsetFlag(_ns, key) { delete flags[key]; },
      async update(patch) { updates.push(patch); }
    };
  };
  const s1 = makeScene("s1", "Мостик");
  const s2 = makeScene("s2", "Верхняя палуба");
  const s3 = makeScene("s3", "Трюм");
  scenesMap.set("s1", s1);
  scenesMap.set("s2", s2);
  scenesMap.set("s3", s3);

  const groups = [{
    id: "g1",
    name: "Первый Полумрак",
    sceneIds: ["s1", "s2", "s3"],
    veil: { base: 1, manual: 0, god: "", factors: {}, rituals: [], log: [] },
    env: { weather: "shipnorm", temp: 20, gravity: 1, rad: 0, note: "" },
    night: { terror: 0, light: "normal", shift: 0, showFear: false, syncDarkness: false },
    subgroups: [{
      id: "sub1",
      name: "Верхние Палубы",
      sceneIds: ["s1", "s2"],
      veil: { base: 4, manual: 0, god: "khorne", factors: {}, rituals: [], log: [] },
      env: { weather: "breach", temp: -20, gravity: 0, rad: 2, note: "Разгерметизация" }
    }]
  }];
  settingsMap.set("sceneGroups", groups);
  settingsMap.set("nexusSubgroupControls", true);

  try {
    globalThis.game = {
      user: { isGM: true, name: "GM" },
      scenes: { get: (id) => scenesMap.get(id) },
      settings: {
        get: (_ns, k) => settingsMap.get(k),
        set: async (_ns, k, v) => { settingsMap.set(k, v); }
      }
    };

    assert.equal(primarySubgroupForScene("s1")?.subgroup?.id, "sub1");
    assert.equal(primarySubgroupForScene("s3"), null);

    // Завеса: s1 берёт override подгруппы (base 4), s3 — группы (base 1)
    assert.equal(resolveVeilContainer(s1).kind, "subgroup");
    assert.equal(resolveVeilContainer(s1).read().base, 4);
    assert.equal(resolveVeilContainer(s3).kind, "group");
    assert.equal(resolveVeilContainer(s3).read().base, 1);

    // Среда: s1 берёт override подгруппы (breach), s3 — группы (shipnorm)
    assert.equal(resolveEnvContainer(s1).kind, "subgroup");
    assert.equal(resolveEnvContainer(s1).read().weather, "breach");
    assert.equal(resolveEnvContainer(s3).kind, "group");
    assert.equal(resolveEnvContainer(s3).read().weather, "shipnorm");

    // Выключение настройки nexusSubgroupControls возвращает чтение на уровень группы
    settingsMap.set("nexusSubgroupControls", false);
    assert.equal(resolveVeilContainer(s1).kind, "group");
    assert.equal(resolveEnvContainer(s1).kind, "group");

    // Массовое применение Тьмы и Террора на подгруппу [s1, s2]
    const n = await applyNightToScenes(["s1", "s2"], {
      terror: 6,
      light: "dark",
      shift: -1,
      showFear: true,
      syncDarkness: true,
      reason: "Тест Террора"
    });
    assert.equal(n, 2);
    assert.equal(s1.getFlag("warhammer-dbc", "night").terror, 6);
    assert.equal(s2.getFlag("warhammer-dbc", "night").light, "dark");
    assert.equal(s1.getFlag("warhammer-dbc", "night").showFear, true);
    assert.equal(s1.updates[0]["environment.darknessLevel"], 0.88);
    assert.equal(s3.getFlag("warhammer-dbc", "night"), undefined, "Сцена вне подгруппы не должна быть затронута");

    // Логика отображения визуальной шкалы Страха
    assert.equal(shouldShowFearHud({ terror: 0, light: "normal", showFear: null }, true), false);
    assert.equal(shouldShowFearHud({ terror: 0, light: "normal", showFear: true }, true), true);
    assert.equal(shouldShowFearHud({ terror: 5, light: "dark", showFear: false }, true), false);
    assert.equal(shouldShowFearHud({ terror: 3, light: "normal", showFear: null }, true), true);
    assert.equal(shouldShowFearHud({ terror: 0, light: "dark", showFear: null }, true), true);
    assert.equal(shouldShowFearHud({ terror: 10, light: "dark", showFear: true }, false), false);

    // Нормализация NightTerror
    assert.deepEqual(normalizeNightTerror({ terror: 99, light: "invalid", shift: -5, showFear: 1 }), {
      terror: 10, light: "normal", shift: -1, showFear: true, syncDarkness: false
    });
  } finally {
    globalThis.game = prevGame;
  }
});

test("Все 6 новых переключателей доступны в схеме пульта настроек Warhammer DBC", () => {
  for (const key of [
    "manualInitiativeEdit",
    "actionWheelMultiToken",
    "nexusSubgroupControls",
    "nexusNightTerror",
    "enableFearHud",
    "clientShowFearHud"
  ]) {
    assert.ok(SETTING_MAP[key], `Отсутствует настройка '${key}' в SETTING_MAP`);
  }
});
