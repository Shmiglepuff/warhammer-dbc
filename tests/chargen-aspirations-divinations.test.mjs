// tests/chargen-aspirations-divinations.test.mjs
// Тесты Стремлений (Хаос/Лоялисты), Предсказаний d100 (25 записей) и умной раскидки склонностей в мастере создания.

import test from "node:test";
import assert from "node:assert/strict";

import {
  ASPIRATIONS,
  aspirationTablesFor,
  aspirationDesc,
  resolveAspirationEffects
} from "../module/constants/aspirations.mjs";
import {
  DIVINATIONS,
  divinationByRoll,
  divinationById,
  resolveDivinationEffects
} from "../module/constants/divinations.mjs";
import { APTITUDES } from "../module/constants/characteristics.mjs";
import { CharGenCharsAptitudesMixin } from "../module/apps/chargen/step-chars-aptitudes.mjs";
import { CharGenAspirationsMixin } from "../module/apps/chargen/step-aspirations.mjs";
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

test("1. ASPIRATIONS: 5 таблиц по 10 записей, корректные таблицы Хаоса/Лоялистов и loyalDesc у «Вера»", () => {
  for (const key of ["pride", "motivation", "disgrace", "weakness", "imperialMotivation"]) {
    const list = ASPIRATIONS[key];
    assert.equal(list?.length, 10, `Таблица ${key} должна содержать 10 записей`);
    for (let r = 1; r <= 10; r++) {
      assert.ok(list.some(i => i.n === r), `${key} roll ${r}`);
    }
  }
  assert.deepEqual(aspirationTablesFor("heretic").map(t => t.key), ["pride", "motivation", "disgrace"]);
  assert.deepEqual(aspirationTablesFor("loyalist").map(t => t.key), ["pride", "imperialMotivation", "weakness"]);

  const faith = ASPIRATIONS.pride.find(i => i.n === 4);
  assert.ok(faith?.loyalDesc, "pride:4 «Вера» имеет отдельное описание для лоялистов");
  assert.notEqual(aspirationDesc(faith, "loyalist"), aspirationDesc(faith, "heretic"));
});

test("2. resolveAspirationEffects: плоские бонусы, 'или'-выборы, «Совершенство» (3 разных стата) и незавершённые выборы", () => {
  // Плоские: Гордость 1 (+5 Inf, +5 Fel, -5 WP), Гордость 10 («Богатство» +1 R4, -3 WP),
  // Мотивация 4 («Бессмертие» +2 Раны, +2 T, -5 WS), Позор 9 («Растраты» +3 Раны, -1 ОС)
  const flat = resolveAspirationEffects([
    { id: "pride:1" },
    { id: "motivation:4" },
    { id: "disgrace:9" }
  ], { alignment: "heretic" });
  assert.equal(flat.inf, 5);
  assert.equal(flat.chars.fel, 5);
  assert.equal(flat.chars.wp, -5);
  assert.equal(flat.chars.t, 2);
  assert.equal(flat.chars.ws, -5);
  assert.equal(flat.wounds, 5); // +2 + 3
  assert.equal(flat.gpMod, -1);
  assert.equal(flat.unresolved.length, 0);

  const wealth = resolveAspirationEffects([{ id: "pride:10" }]);
  assert.equal(wealth.extraGearR4, 1);
  assert.equal(wealth.chars.wp, -3);

  // «или»-выбор: pride:2 (+5 F или P, -5 T) и pride:8 (+5 WS или BS, -5 I)
  const missingChoice = resolveAspirationEffects([{ id: "pride:2" }], { alignment: "heretic" });
  assert.equal(missingChoice.unresolved.length, 1);
  assert.equal(missingChoice.chars.t, -5);

  const resolvedChoice = resolveAspirationEffects([{ id: "pride:8", choice: "ws" }], { alignment: "heretic" });
  assert.equal(resolvedChoice.unresolved.length, 0);
  assert.equal(resolvedChoice.chars.ws, 5);
  assert.equal(resolvedChoice.chars.int, -5);

  // «Совершенство» (motivation:8): +5 одной х-ке и -3 двум другим (все 3 разные)
  const perfDup = resolveAspirationEffects([{ id: "motivation:8", up: "ws", down: ["ws", "fel"] }]);
  assert.ok(perfDup.unresolved.length > 0, "совпадающие характеристики в Совершенстве считаются незавершённым выбором");

  const perfOk = resolveAspirationEffects([{ id: "motivation:8", up: "ws", down: ["int", "fel"] }]);
  assert.equal(perfOk.unresolved.length, 0);
  assert.equal(perfOk.chars.ws, 5);
  assert.equal(perfOk.chars.int, -3);
  assert.equal(perfOk.chars.fel, -3);

  // Лоялистская слабость с «или» (weakness:3 «Гнев»: +5 WS или BS, -2 W, -1 Рана)
  const weak = resolveAspirationEffects([{ id: "weakness:3", choice: "bs" }], { alignment: "loyalist" });
  assert.equal(weak.unresolved.length, 0);
  assert.equal(weak.chars.bs, 5);
  assert.equal(weak.chars.wp, -2);
  assert.equal(weak.wounds, -1);
});

test("3. DIVINATIONS: ровно 25 записей, непрерывное покрытие 1..100 без дыр и пересечений + нормализованная запись 88–91", () => {
  assert.equal(DIVINATIONS.length, 25);
  for (let r = 1; r <= 100; r++) {
    const matches = DIVINATIONS.filter(d => r >= d.from && r <= d.to);
    assert.equal(matches.length, 1, `Бросок d100=${r} должен попадать ровно в 1 Предсказание`);
    assert.equal(divinationByRoll(r)?.id, matches[0].id);
  }
  assert.equal(divinationByRoll(0), null);
  assert.equal(divinationByRoll(101), null);
  assert.equal(divinationByRoll(1)?.id, "div01");
  assert.equal(divinationByRoll(5)?.id, "div02");
  assert.equal(divinationByRoll(6)?.id, "div03");
  assert.equal(divinationByRoll(88)?.id, "div22");
  assert.equal(divinationByRoll(91)?.id, "div22");
  assert.equal(divinationByRoll(100)?.id, "div25");

  // 88–91 («Ты рожден для войны»): все 5 физических характеристик
  const d22 = divinationById("div22");
  assert.deepEqual(d22.fx.orUp.stats, ["ws", "bs", "s", "t", "ag"]);
  assert.deepEqual(d22.fx.orDown.stats, ["int", "fel"]);
});

test("4. resolveDivinationEffects: плоские, выборы характеристик/талантов, +5 Ран, +3 Порчи, +1 Очко Бесчестья", () => {
  const fx02 = resolveDivinationEffects({ id: "div02" });
  assert.equal(fx02.chars.per, 5);
  assert.deepEqual(fx02.talents, ["Paranoia"]);
  assert.equal(fx02.unresolved.length, 0);

  const fx07Miss = resolveDivinationEffects({ id: "div07" });
  assert.equal(fx07Miss.unresolved.length, 1);
  const fx07Ok = resolveDivinationEffects({ id: "div07", talent: "Lightning Reflexes" });
  assert.equal(fx07Ok.unresolved.length, 0);
  assert.deepEqual(fx07Ok.talents, ["Lightning Reflexes"]);

  const fx16 = resolveDivinationEffects({ id: "div16" });
  assert.equal(fx16.chars.wp, 3);
  assert.equal(fx16.cor, 3);

  const fx19 = resolveDivinationEffects({ id: "div19" });
  assert.equal(fx19.wounds, 5);
  assert.equal(fx19.chars.t, 5);

  const fx22 = resolveDivinationEffects({ id: "div22", up: "t", down: "fel" });
  assert.equal(fx22.unresolved.length, 0);
  assert.equal(fx22.chars.t, 3);
  assert.equal(fx22.chars.fel, -3);

  const fx25 = resolveDivinationEffects({ id: "div25" });
  assert.equal(fx25.infPoint, 1);
});

test("5. _autoAptitudes() НИКОГДА не даёт 'psyker' не-псайкерам/Париям и не выдаёт удалённые leadership/inf", () => {
  const validKeys = new Set(Object.keys(APTITUDES).filter(k => k !== "general"));

  const makeMockChargen = ({ isPsyker = false, subKey = "", isTechpriest = false, charBonus = {}, totals = {} } = {}) => {
    const inst = Object.create(CharGenCharsAptitudesMixin.prototype);
    inst.S = { raceKey: "human", subKey, archKey: "test", ynnariPast: "", harlequinPast: "", rolls: {} };
    inst.arch = { isPsyker, isTechpriest, charBonus };
    inst.sub = subKey ? { key: subKey } : null;
    inst.race = { key: "human" };
    inst.past = null;
    inst.resolved = { race: inst.race, sub: inst.sub, past: null, arch: inst.arch };
    inst.sheet = {
      _creationCharSum: () => ({ ws: 30, bs: 30, s: 30, t: 30, ag: 30, int: 30, per: 30, wp: 30, fel: 30 })
    };
    inst._noAlign = () => false;
    inst._pastKey = () => "";
    inst._affilKind = () => "";
    inst._loyalOriginMods = () => ({});
    inst._affilMods = () => ({});
    inst._aspirAndDivCharMods = () => ({});
    inst._trainingPlan = { skills: [{ key: "athletics" }, { key: "dodge" }] };
    inst._totals = () => ({ ws: 45, bs: 35, s: 40, t: 40, ag: 40, int: 30, per: 35, wp: 45, fel: 30, ...totals });
    return inst;
  };

  // Обычный воин с высоким WP (не псайкер)
  const fighter = makeMockChargen({ isPsyker: false, charBonus: { ws: 5, wp: 5 }, totals: { wp: 55 } });
  fighter._autoAptitudes();
  const fApts = fighter.S.aptitudes;
  assert.equal(fApts.length, 8);
  assert.equal(new Set(fApts).size, 8);
  assert.equal(fApts.includes("psyker"), false, "Не-псайкер не получает склонность psyker");
  assert.equal(fApts.includes("leadership"), false);
  assert.equal(fApts.includes("inf"), false);
  assert.ok(fApts.every(k => validKeys.has(k)));

  // Пария (даже если бы у архетипа случайно стоял isPsyker)
  const pariah = makeMockChargen({ isPsyker: true, subKey: "pariah", totals: { wp: 60 } });
  pariah._autoAptitudes();
  const pApts = pariah.S.aptitudes;
  assert.equal(pApts.length, 8);
  assert.equal(pApts.includes("psyker"), false, "Пария никогда не получает psyker");

  // Настоящий псайкер получает psyker
  const psyker = makeMockChargen({ isPsyker: true, charBonus: { wp: 5, int: 5 } });
  psyker._autoAptitudes();
  const psyApts = psyker.S.aptitudes;
  assert.equal(psyApts.length, 8);
  assert.equal(psyApts.includes("psyker"), true, "Псайкер получает склонность psyker");

  // Техножрец получает tech
  const tech = makeMockChargen({ isTechpriest: true, charBonus: { int: 5, t: 5 } });
  tech._autoAptitudes();
  const tApts = tech.S.aptitudes;
  assert.equal(tApts.length, 8);
  assert.equal(tApts.includes("tech"), true, "Техножрец получает склонность tech");
});

test("6. Шаг Стремлений скрывает Предсказания при выключенном хоумруле и показывает при включённом", () => {
  const makeAspHost = (raceKey = "human", align = "heretic") => {
    const inst = Object.create(CharGenAspirationsMixin.prototype);
    inst.S = {
      raceKey,
      align,
      aspirations: [],
      aspirAutoApply: true,
      divination: { id: "", roll: 0, autoApply: true, up: "", down: "", talent: "" }
    };
    inst._noAlign = () => false;
    return inst;
  };

  withSettings({ [HOUSERULE_KEYS.divinations]: false }, () => {
    const html = makeAspHost("human", "heretic")._aspirationsStep();
    assert.ok(html.includes("Гордость"), "Стремления рендерятся");
    assert.equal(html.includes('data-act="div-roll"'), false, "Блок Предсказаний скрыт, пока хоумрул выключен");
  });

  withSettings({ [HOUSERULE_KEYS.divinations]: true }, () => {
    const html = makeAspHost("human", "loyalist")._aspirationsStep();
    assert.ok(html.includes("Мотивация Империума"), "Для лоялиста показана таблица Книги Трона");
    assert.ok(html.includes('data-act="div-roll"'), "Блок Предсказаний показан при включённом хоумруле");
  });

  withSettings({ [HOUSERULE_KEYS.divinations]: false }, () => {
    const html = makeAspHost("custodes", "loyalist")._aspirationsStep();
    assert.ok(/Кустодес|Кустоди/i.test(html), "Для Кустодес выводится пояснение об отсутствии Стремлений");
  });
});
