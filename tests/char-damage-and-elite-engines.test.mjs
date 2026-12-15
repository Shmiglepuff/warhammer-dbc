import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= {
  applications: { api: { DialogV2: {} } },
  utils: { deepClone: (x) => structuredClone(x), mergeObject: (a, b) => ({ ...a, ...b }) }
};

import {
  SLOW_CHAR_DAMAGE_FLAG,
  addSlowCharDamage,
  computeRestCharDamageRecovery,
  hasAnyCharDamage
} from "../module/helpers/char-damage-recovery.mjs";
import {
  computePsyManifestPlan,
  getAvailablePsyPaths,
  isPsyPathAvailable
} from "../module/sheets/character/psy-rules.mjs";
import {
  SIGILLITE_ENGINE_ID,
  engineContext,
  engineMax,
  engineValue,
  peekLoyalEngineCharge,
  setEngineValue,
  spendEngine
} from "../module/loyalists/engine.mjs";

function makeMockActor({
  id = "act_test",
  name = "Тест",
  eliteArchetype = "",
  pr = 5,
  wp = 50,
  per = 50,
  t = 40,
  fel = 40,
  int = 50,
  inf = 60,
  cor = 0,
  hasTrueFaith = false,
  faithValue = 3,
  faithMax = 3,
  wounds = { value: 12, max: 16, critical: 0 },
  fatigue = { value: 0, max: 9 },
  conditions = {},
  skills = {},
  groupSkills = {},
  items = []
} = {}) {
  const flags = { "warhammer-dbc": {} };
  const actor = {
    id,
    name,
    isOwner: true,
    items,
    flags,
    system: {
      eliteArchetype,
      isPsyker: true,
      hasTrueFaith,
      faithPoints: { value: faithValue, max: hasTrueFaith ? faithMax : 0 },
      sainthood: 0,
      saintMiracles: 2,
      corruption: { value: cor },
      wounds: { ...wounds },
      fatigue: { ...fatigue },
      conditions: { ...conditions },
      charDamage: { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0, inf: 0 },
      psyker: { rating: pr, currentRating: pr, sustain: 0, class: "bound" },
      characteristics: {
        ws: { total: 40, bonus: 4 },
        bs: { total: 40, bonus: 4 },
        s: { total: 40, bonus: 4 },
        t: { total: t, bonus: Math.floor(t / 10) },
        ag: { total: 40, bonus: 4 },
        int: { total: int, bonus: Math.floor(int / 10) },
        per: { total: per, bonus: Math.floor(per / 10) },
        wp: { total: wp, bonus: Math.floor(wp / 10) },
        fel: { total: fel, bonus: Math.floor(fel / 10) },
        inf: { base: inf, total: inf, bonus: Math.floor(inf / 10) }
      },
      skills: {
        psyniscience: { rank: "trained", total: per + 10 },
        command: { rank: "trained", total: fel + 10 },
        ...skills
      },
      groupSkills
    },
    getFlag(ns, k) { return flags[ns]?.[k]; },
    async setFlag(ns, k, v) {
      flags[ns] ||= {};
      flags[ns][k] = structuredClone(v);
      return actor;
    },
    async unsetFlag(ns, k) {
      if (flags[ns]) delete flags[ns][k];
      return actor;
    },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ||= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return actor;
    }
  };
  return actor;
}

function withStubbedRoll(sequence, fn) {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevCfg = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const chats = [];
  let idx = 0;
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
  globalThis.game = { user: { isGM: true, targets: new Set() }, settings: { get: () => "publicroll" } };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor?.name || "test" }),
    create: async (msg) => { chats.push(msg); return msg; }
  };
  globalThis.Roll = class StubRoll {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      const val = sequence[Math.min(idx++, sequence.length - 1)];
      this.total = typeof val === "function" ? val(this.formula) : val;
      return this;
    }
  };
  return Promise.resolve()
    .then(() => fn(chats))
    .finally(() => {
      globalThis.Roll = prevRoll;
      globalThis.ChatMessage = prevChat;
      globalThis.CONFIG = prevCfg;
      globalThis.ui = prevUi;
      globalThis.game = prevGame;
    });
}

test("1. Восстановление Урона в характеристики: обычный 1/ч, Импровизированная Руна 1/8 ч, Полый Сосуд 1/24 ч", () => {
  // Обычный урон: 1 за час на Отдыхе, 8 за 8 часов на Сне
  const r1 = computeRestCharDamageRecovery({ ws: 3, t: 10 }, [], 1);
  assert.equal(r1.totalHealed, 2);
  assert.equal(r1.updates["system.charDamage.ws"], 2);
  assert.equal(r1.updates["system.charDamage.t"], 9);

  const r8 = computeRestCharDamageRecovery({ ws: 3, t: 10 }, [], 8);
  assert.equal(r8.updates["system.charDamage.ws"], 0);
  assert.equal(r8.updates["system.charDamage.t"], 2);

  // Импровизированная Руна (1 в S, A, W — восстановление строго 1 за 8 ч)
  let slow = [];
  for (const ck of ["s", "ag", "wp"]) {
    slow = addSlowCharDamage(slow, ck, 1, { intervalHours: 8, source: "Импровизированная Руна" });
  }
  const dmg = { s: 1, ag: 1, wp: 1 };
  assert.equal(hasAnyCharDamage(dmg), true);

  // 1 час Отдыха НЕ снимает урон от Импровизированной Руны, но копит прогресс 1/8 ч
  const after1h = computeRestCharDamageRecovery(dmg, slow, 1);
  assert.equal(after1h.totalHealed, 0);
  assert.equal(after1h.updates["system.charDamage.s"], undefined);
  assert.equal(after1h.nextPools[0].progressHours, 1);
  assert.equal(after1h.slowNotes.length, 3);

  // Сон (8 ч) снимает ровно 1 урон в S, A, W и очищает медленные пулы
  const after8h = computeRestCharDamageRecovery(dmg, slow, 8);
  assert.equal(after8h.updates["system.charDamage.s"], 0);
  assert.equal(after8h.updates["system.charDamage.ag"], 0);
  assert.equal(after8h.updates["system.charDamage.wp"], 0);
  assert.equal(after8h.nextPools.length, 0);

  // Смешанный урон (2 обычного + 1 Импровизированная Руна в S): 1 ч лечит 1 обычный и копит +1/8 ч руны
  const mixed = computeRestCharDamageRecovery(
    { s: 3 },
    addSlowCharDamage([], "s", 1, { intervalHours: 8, source: "Импровизированная Руна" }),
    1
  );
  assert.equal(mixed.updates["system.charDamage.s"], 2);
  assert.equal(mixed.nextPools[0].amount, 1);
  assert.equal(mixed.nextPools[0].progressHours, 1);

  // Полый Сосуд Астрономикона (1/24 ч): три сна по 8 ч снимают ровно 1 урон в T
  const tSlow = addSlowCharDamage([], "t", 2, { intervalHours: 24, source: "Полый Сосуд Астрономикона" });
  let step = computeRestCharDamageRecovery({ t: 2 }, tSlow, 8);
  assert.equal(step.totalHealed, 0);
  assert.equal(step.nextPools[0].progressHours, 8);
  step = computeRestCharDamageRecovery({ t: 2 }, step.nextPools, 8);
  assert.equal(step.totalHealed, 0);
  assert.equal(step.nextPools[0].progressHours, 16);
  step = computeRestCharDamageRecovery({ t: 2 }, step.nextPools, 8);
  assert.equal(step.updates["system.charDamage.t"], 1);
  assert.equal(step.nextPools[0].amount, 1);
  assert.equal(step.nextPools[0].progressHours, 0);
});

test("2. Путь Силы «Руны Сигиллитов» доступен исключительно психосилам, купленным как Руна", () => {
  const sig = makeMockActor({ eliteArchetype: "Последователь Ордена Сигиллитов", pr: 6 });
  const regularPower = { name: "Обычный Телекинез", system: { discipline: "telekinesis", subtype: "Сокрушение", prRequired: 2, sigilliteRune: false } };
  const runePower = { name: "Рунный Огонь", system: { discipline: "pyromancy", subtype: "Ярость пламени", prRequired: 2, sigilliteRune: true } };

  assert.equal(isPsyPathAvailable(sig, "sigilliteRunes", regularPower), false);
  assert.equal(isPsyPathAvailable(sig, "sigilliteRunes", runePower), true);

  const regPaths = getAvailablePsyPaths(sig, regularPower).map(([k]) => k);
  const runePaths = getAvailablePsyPaths(sig, runePower).map(([k]) => k);
  assert.equal(regPaths.includes("sigilliteRunes"), false);
  assert.equal(runePaths.includes("sigilliteRunes"), true);

  // Прямой вызов computePsyManifestPlan с path: "sigilliteRunes" на обычной силе должен блокироваться
  const planReg = computePsyManifestPlan(sig, regularPower, { path: "sigilliteRunes", mPR: 4, mode: "normal" });
  assert.ok(!planReg.PATH?.sigilliteHybrid, "Обычная психосила не может использовать Путь Силы «Руны Сигиллитов»");

  // А на психосиле-Руне путь работает штатно
  const planRune = computePsyManifestPlan(sig, runePower, { path: "sigilliteRunes", mPR: 4, mode: "normal" });
  assert.equal(Boolean(planRune.PATH?.sigilliteHybrid), true);
});

test("3. Импровизированная Руна Сигиллита записывает медленный пул 1/8 ч в S, A и W", async () => {
  const sig = makeMockActor({
    eliteArchetype: "Последователь Ордена Сигиллитов",
    pr: 5,
    items: [{ type: "talent", name: "Improvised Rune / Импровизированная Руна" }]
  });
  await withStubbedRoll([1], async () => {
    await spendEngine(sig, 1, SIGILLITE_ENGINE_ID);
  });
  assert.equal(sig.system.charDamage.s, 1);
  assert.equal(sig.system.charDamage.ag, 1);
  assert.equal(sig.system.charDamage.wp, 1);
  const slow = sig.getFlag("warhammer-dbc", SLOW_CHAR_DAMAGE_FLAG);
  assert.equal(slow.length, 3);
  assert.ok(slow.every(p => p.intervalHours === 8 && p.amount === 1));
});

test("4. Четыре Астропата: без счётчиков/точек, статичная эмблема Astra Telepathica, компактные кнопки-подсказки и автоматизация", async () => {
  const astroNames = [
    "Астропат-Трансцендент",
    "Мастер Хора",
    "Боевой Астропат",
    "Корабельный Астропат"
  ];
  for (const name of astroNames) {
    const a = makeMockActor({ eliteArchetype: name, pr: 5 });
    const ctx = engineContext(a);
    assert.ok(ctx, `Двигатель найден для ${name}`);
    assert.equal(ctx.noCounter, true, `${name}: noCounter`);
    assert.equal(ctx.isAstraEmblem, true, `${name}: isAstraEmblem`);
    assert.equal(ctx.compactSpends, true, `${name}: compactSpends`);
    assert.equal(ctx.pips.length, 0, `${name}: без точек`);
    assert.equal(engineMax(a), 0, `${name}: max 0`);
    assert.equal(ctx.spends.length, 3, `${name}: 3 кнопки`);
    assert.ok(ctx.spends.every(s => Boolean(s.action) && Boolean(s.tooltip)), `${name}: у каждой кнопки есть action и tooltip`);
  }

  // Астропат-Трансцендент: Безопасный режим эPR = тPR - 2 (мин. 1)
  const trans = makeMockActor({ eliteArchetype: "Астропат-Трансцендент", pr: 6, t: 40, wp: 55, per: 55 });
  const pow = { name: "Телепатия", system: { discipline: "telepathy", prRequired: 1 } };
  const safePlan = computePsyManifestPlan(trans, pow, { mPR: 6, mode: "safe" });
  assert.equal(safePlan.ePR, 4, "Безопасный режим Трансцендента: 6 - 2 = 4 эPR");

  // Автоматизация кнопок Трансцендента
  await withStubbedRoll([3, 8, 12, 75], async () => {
    // 1. Полый Сосуд (1d5 = 3 T урона, 24ч пул, +2 эPR / -15 Фен.)
    const vRes = await spendEngine(trans, 0, null, { confirm: true });
    assert.equal(vRes.dmg, 3);
    assert.equal(trans.system.charDamage.t, 3);
    assert.equal(trans.getFlag("warhammer-dbc", SLOW_CHAR_DAMAGE_FLAG)[0].intervalHours, 24);
    const ch = peekLoyalEngineCharge(trans);
    assert.equal(ch.psyEpr, 2);
    assert.equal(ch.psyPhen, -15);

    // 2. Отблеск Золотого Трона (+2 Усталости, 1d10+бPR=8)
    const gRes = await spendEngine(trans, 1, null, { confirm: true });
    assert.equal(trans.system.fatigue.value, 2);
    assert.equal(gRes.dmg, 8);

    // 3. Взор Сквозь Пелену (встречный 12 vs 75 → победа + инспекция цели)
    const heretic = makeMockActor({ name: "Культист", cor: 35, wp: 30, items: [{ type: "trait", name: "Метка Тзинча" }] });
    const zRes = await spendEngine(trans, 2, null, { confirm: true, targetActor: heretic });
    assert.equal(zRes.won, true);
  });

  // Мастер Хора: Унисон, Ретранслятор, Буфер
  const choir = makeMockActor({ eliteArchetype: "Мастер Хора", pr: 4, fel: 50, wp: 50, fatigue: { value: 2, max: 9 } });
  await withStubbedRoll([10], async () => {
    const c1 = await spendEngine(choir, 0, null, { mode: "unison", count: 4 });
    assert.equal(c1.bonus, 10);
    assert.equal(peekLoyalEngineCharge(choir).psyTest, 10);

    const c2 = await spendEngine(choir, 1, null, { skill: "psyniscience", distRoll: 4 });
    assert.ok(c2.shifts >= 2);

    const c3 = await spendEngine(choir, 2, null, { mode: "fatigue" });
    assert.equal(c3.after, 1);
    assert.equal(choir.system.fatigue.value, 1);
  });

  // Боевой Астропат: Вокс-Контур, Тактическая Синхронизация (с Mind-Shield Lattice), Психические Помехи (с адаптацией)
  const battle = makeMockActor({
    eliteArchetype: "Боевой Астропат", pr: 4, per: 60, wp: 50,
    items: [{ type: "talent", name: "Mind-Shield Lattice / Оплетение Щитом" }]
  });
  await withStubbedRoll([5, 80, 10, 75], async () => {
    const b1 = await spendEngine(battle, 0, null, { mode: "toggle" });
    assert.equal(b1.active, true);
    assert.equal(engineContext(battle).spends[0].badge, "ВКЛ");

    const b2 = await spendEngine(battle, 1, null, { mode: "mental" });
    assert.equal(b2.bonus, 20, "Mind-Shield Lattice усиливает Подпор до +20");
    assert.equal(peekLoyalEngineCharge(battle).mentalDef, 20);

    const enemy = makeMockActor({ id: "en1", name: "Офицер", wp: 35 });
    const b3a = await spendEngine(battle, 2, null, { confirm: true, targetActor: enemy });
    assert.equal(b3a.won, true);
    assert.ok(b3a.penalty <= -10 && b3a.penalty >= -20);
    assert.equal(b3a.nextAdapt, 10);

    // Повторный удар по той же цели с пробитием адаптации (+1 Усталость)
    await spendEngine(battle, 2, null, { confirm: true, targetActor: enemy, pushAdapt: true });
    assert.equal(battle.system.fatigue.value, 1);
  });

  // Корабельный Астропат: Песнь Геллера, Сонастройка с Навигатором (Локус), Пеленг
  const ship = makeMockActor({ eliteArchetype: "Корабельный Астропат", pr: 4, per: 50 });
  await withStubbedRoll([15, 20], async () => {
    const s1 = await spendEngine(ship, 0, null, { mode: "sense" });
    assert.equal(s1.ev.success, true);

    const s2 = await spendEngine(ship, 1, null, { mode: "locus", spendN: 2 });
    assert.equal(s2.shipLocus, 3, "P.b=5 − 2 = 3 Локуса");
    assert.equal(s2.phenMod, -10);
    assert.equal(peekLoyalEngineCharge(ship).psyPhen, -10);

    const s3 = await spendEngine(ship, 2, null, { confirm: true, landmark: "Маяк" });
    assert.equal(s3.ev.success, true);
  });
});

test("5. Благословлённый: золотая эмблема Экклезиархии на Очках Веры, компактные кнопки и автоматизация", async () => {
  const blessed = makeMockActor({
    eliteArchetype: "Благословлённый",
    hasTrueFaith: true,
    faithValue: 3,
    faithMax: 3,
    wp: 50,
    inf: 62,
    items: [{ type: "talent", name: "Hands of Healing / Целящие Руки" }]
  });
  const ctx = engineContext(blessed);
  assert.equal(ctx.isEcclesiarchyEmblem, true);
  assert.equal(ctx.noCounter, false);
  assert.equal(ctx.compactSpends, true);
  assert.equal(ctx.pips.length, 0);
  assert.equal(engineMax(blessed), 3);
  assert.equal(engineValue(blessed), 3);

  // Изменение счётчика двигателя напрямую обновляет system.faithPoints.value
  await setEngineValue(blessed, 2);
  assert.equal(blessed.system.faithPoints.value, 2);
  assert.equal(engineContext(blessed).pct, 67);

  await withStubbedRoll([9, 10, 80, 11], async () => {
    // 1. Ореол Святости (переключатель)
    const h = await spendEngine(blessed, 0);
    assert.equal(h.active, true);
    assert.equal(h.radius, 15);
    assert.equal(engineContext(blessed).spends[0].badge, "ВКЛ");

    // 2. Путь к Беатификации (+1 Чудо, +1 Inf 1/сессию до 75; Прегрешение −2 Inf)
    const m1 = await spendEngine(blessed, 1, null, { mode: "miracle" });
    assert.equal(m1.miracles, 3);
    assert.equal(m1.gainedInf, true);
    assert.equal(blessed.system.characteristics.inf.base, 63);
    const m2 = await spendEngine(blessed, 1, null, { mode: "miracle" });
    assert.equal(m2.gainedInf, false, "Повторно в той же сессии Inf не растёт");
    await spendEngine(blessed, 1, null, { mode: "sin" });
    assert.equal(blessed.system.characteristics.inf.base, 61);

    // 3a. Прикосновение Благодати — Возложение Рук (−1 Очко Веры, лечит Раны + снимает Кровотечение + 1 Усталость от Целящих Рук)
    const ally = makeMockActor({
      name: "Гвардеец",
      wounds: { value: 4, max: 14, critical: 2 },
      fatigue: { value: 2, max: 8 },
      conditions: { bleeding: true }
    });
    const gHeal = await spendEngine(blessed, 2, null, { mode: "heal", targetActor: ally });
    assert.equal(gHeal.leftFaith, 1);
    assert.equal(blessed.system.faithPoints.value, 1);
    assert.equal(ally.system.wounds.critical, 0);
    assert.equal(ally.system.wounds.value, 11, "2 в крит + 7 в раны = 4+7=11");
    assert.equal(ally.system.conditions.bleeding, false);
    assert.equal(ally.system.fatigue.value, 1, "Целящие Руки сняли 1 Усталость");

    // 3b. Прикосновение Благодати — Слово Изгнания (−1 Очко Веры, встречный W vs W + 11 непогл. E Sanctified)
    const daemon = makeMockActor({ name: "Демон", wp: 35, wounds: { value: 10, max: 10, critical: 0 } });
    const gBan = await spendEngine(blessed, 2, null, { mode: "banish", targetActor: daemon });
    assert.equal(gBan.won, true);
    assert.equal(gBan.dmg, 11);
    assert.equal(blessed.system.faithPoints.value, 0);
    assert.equal(daemon.system.wounds.value, 0);
    assert.equal(daemon.system.wounds.critical, 1);
    assert.equal(engineContext(blessed).spends[2].dis, true, "При 0 Очков Веры кнопка Прикосновения Благодати отключена");
  });
});
