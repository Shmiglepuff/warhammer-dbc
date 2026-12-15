import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= {
  applications: { api: { DialogV2: {} } },
  utils: { deepClone: (x) => structuredClone(x), mergeObject: (a, b) => ({ ...a, ...b }) }
};

import { TOAD_ELITES } from "../module/constants/toad-extra.mjs";
import { ELITE_TALENTS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { SIGILLITE_RUNES_GROUP_KEY, SIGILLITE_RUNES_GROUP_LABEL } from "../module/constants/disciplines.mjs";
import {
  buildSigilliteCanonicalMaps,
  diffSigilliteDoc,
  runSigilliteTalentsFix
} from "../module/seed/sigillite-talents-fix.mjs";
import {
  computePsyManifestPlan,
  computeSigilliteRuneCastCost,
  getAvailablePsyPaths,
  hasPreparedRuneTalent,
  isPsyPathAvailable,
  isSigilliteFollower,
  resolveSigilliteSubPaths,
  sigilliteRunePurchaseInfo
} from "../module/sheets/character/psy-rules.mjs";
import { promptSigillitePsyPurchase } from "../module/sheets/character/psy-dialog.mjs";
import { applyPsyPowersContext, applyPsykerContext } from "../module/sheets/helpers/powers.mjs";
import {
  SIGILLITE_ENGINE_ID,
  engineContext,
  engineMax,
  engineMode,
  engineOf,
  engineValue,
  enginesContext,
  enginesOf,
  flArcheotechSteps,
  loyalEnginesPanelContext,
  peekLoyalEngineCharge,
  refundSigilliteRuneStrike,
  setEngineMode,
  setEngineValue,
  setLoyalEnginesUiState,
  sigilliteFirstTurnBonus,
  sigilliteRuneCalculatorRanks,
  sigilliteStartRunes,
  sigilliteTurnGain,
  spendEngine,
  takeLoyalEngineCharge,
  undoSigilliteRuneStrikeStack
} from "../module/loyalists/engine.mjs";
import { eliteReqRows } from "../module/sheets/character/elite-requirements.mjs";

function makePsyActor({
  race = "human",
  alignment = "heretic",
  archetype = "Псайкер",
  eliteArchetype = "",
  eliteArchetypes = null,
  pr = 6,
  groupSkills = {},
  geneSeed = {},
  minions = [],
  items = []
} = {}) {
  return {
    id: "act_psy_1",
    uuid: "Actor.act_psy_1",
    type: "character",
    name: "Тестовый Псайкер",
    items,
    system: {
      race,
      alignment,
      archetype,
      eliteArchetype,
      ...(eliteArchetypes ? { eliteArchetypes } : {}),
      isPsyker: true,
      psyker: { rating: pr, currentRating: pr, sustain: 0, class: "bound" },
      characteristics: {
        wp:  { total: 50, bonus: 5 },
        int: { total: 50, bonus: 5 },
        per: { total: 40, bonus: 4 },
        fel: { total: 35, bonus: 3 },
        t:   { total: 40, bonus: 4 }
      },
      skills: { psyniscience: { total: 40 } },
      groupSkills,
      geneSeed,
      minions
    }
  };
}

test("1. Таланты Сигиллитов в TOAD_ELITES и ELITE_TALENTS_LIBRARY соответствуют актуальной редакции Google Doc", () => {
  const sig = TOAD_ELITES.find(e => e.name === "Последователь Ордена Сигиллитов");
  assert.ok(sig, "Последователь Ордена Сигиллитов найден");
  assert.equal(sig.talents.length, 6);

  const expected = new Map([
    ["Improvised Rune / Импровизированная Руна", { tier: 3, req: "I 40", god: "Тзинч" }],
    ["Prepared Rune / Заготовленная Руна",       { tier: 3, req: "A 40, I 40", god: "Слаанеш" }],
    ["Prometheus Fire / Прометеев Огонь",        { tier: 3, req: "I 40", god: "Тзинч" }],
    ["Rune Library / Библиотека Рун",            { tier: 3, req: "I 40", god: "Тзинч" }],
    ["Rune Calculator / Вычислитель Рун",        { tier: 3, req: "I 50", god: "Нургл" }],
    ["Rune Strike / Рунный Удар",                { tier: 3, req: "I 40", god: "Тзинч" }]
  ]);

  const libTalents = ELITE_TALENTS_LIBRARY.filter(t => t.folder === "Последователь Ордена Сигиллитов");
  assert.equal(libTalents.length, 6);

  for (const tl of libTalents) {
    const exp = expected.get(tl.name);
    assert.ok(exp, `Неожиданный талант Сигиллитов: ${tl.name}`);
    assert.equal(tl.system.tier, exp.tier, `${tl.name}: tier`);
    assert.equal(tl.system.requirement, exp.req, `${tl.name}: req`);
    assert.equal(tl.system.god, exp.god, `${tl.name}: god`);
    assert.deepEqual(tl.system.aptitudes, ["general"], `${tl.name}: aptitudes`);
    assert.doesNotMatch(tl.system.benefit, /спокойной медитации|Реестра|максимум 25|1 раз за игровую сессию/i);
  }
});

test("2. Миграция sigillite-talents-fix обновляет устаревшие записи компендиума и актёров без потери опыта", async () => {
  const maps = buildSigilliteCanonicalMaps();
  const staleTalent = {
    id: "tal_old_1",
    name: "Prepared Rune / Заготовленная Руна",
    type: "talent",
    system: {
      tier: 1,
      requirement: "I 50",
      god: "Чистота",
      aptitudes: ["int", "psyker"],
      benefit: "Перед началом боя, потратив 1 минуту спокойной медитации, Сигиллит подвешивает руну из Реестра...",
      description: "",
      specialization: "Элитный архетип: Сигиллит",
      cost: 750,
      purchased: true
    }
  };
  const patch = diffSigilliteDoc(staleTalent, maps);
  assert.ok(patch, "Устаревший талант должен получить патч");
  assert.equal(patch["system.tier"], 3);
  assert.equal(patch["system.requirement"], "A 40, I 40");
  assert.equal(patch["system.god"], "Слаанеш");
  assert.deepEqual(patch["system.aptitudes"], ["general"]);
  assert.equal(patch["system.specialization"], "Элитный архетип: Последователь Ордена Сигиллитов");
  assert.equal("system.cost" in patch, false, "Потраченный игроком опыт не должен перезаписываться");

  // Симуляция прогона runSigilliteTalentsFix на мок-мире
  const prevGame = globalThis.game;
  const prevItem = globalThis.Item;
  const prevChat = globalThis.ChatMessage;
  const settings = new Map([["sigilliteTalentsFix", 0]]);
  const packUpdates = [];
  const actorUpdates = [];
  try {
    globalThis.Item = {
      async updateDocuments(upds, opts) { packUpdates.push({ upds, opts }); }
    };
    globalThis.ChatMessage = {
      getWhisperRecipients: () => [{ id: "gm1" }],
      create: async () => ({})
    };
    const mockTalentPack = {
      collection: "warhammer-dbc.talents",
      locked: false,
      async getDocuments() { return [staleTalent]; }
    };
    const mockActor = {
      name: "Малкадор",
      items: [structuredClone(staleTalent)],
      async updateEmbeddedDocuments(_t, upds) { actorUpdates.push(upds); }
    };
    globalThis.game = {
      user: { id: "gm1", isGM: true },
      users: { activeGM: { id: "gm1" } },
      settings: {
        get: (_ns, k) => settings.get(k),
        set: async (_ns, k, v) => { settings.set(k, v); }
      },
      packs: new Map([["warhammer-dbc.talents", mockTalentPack]]),
      actors: [mockActor],
      scenes: []
    };

    const res1 = await runSigilliteTalentsFix();
    assert.equal(res1.packUpdated, 1);
    assert.equal(res1.actorItemsUpdated, 1);
    assert.equal(packUpdates.length, 1);
    assert.equal(actorUpdates.length, 1);
    assert.equal(settings.get("sigilliteTalentsFix"), 1);

    // Повторный прогон идемпотентно пропускается
    const res2 = await runSigilliteTalentsFix();
    assert.equal(res2.skipped, true);
  } finally {
    globalThis.game = prevGame;
    globalThis.Item = prevItem;
    globalThis.ChatMessage = prevChat;
  }
});

test("3. Покупка психосилы Сигиллитом: доп-меню «Как Руну» / «Как Обычную» и раздел «Руны Сигиллита» в чарнике", async () => {
  const normalPsyker = makePsyActor({ eliteArchetype: "" });
  const sigillite = makePsyActor({
    eliteArchetypes: [{ name: "Последователь Ордена Сигиллитов", xp: 4000, order: 0 }],
    pr: 6
  });
  const sigPrometheus = makePsyActor({
    eliteArchetype: "Последователь Ордена Сигиллитов",
    pr: 6,
    items: [{ type: "talent", name: "Prometheus Fire / Прометеев Огонь" }]
  });

  assert.equal(isSigilliteFollower(normalPsyker), false);
  assert.equal(isSigilliteFollower(sigillite), true);
  assert.equal(isSigilliteFollower(sigPrometheus), true);

  const telePower = {
    name: "Телекинетический Кулак",
    type: "psychicPower",
    system: { discipline: "telekinesis", subtype: "Сокрушение", prRequired: 3, cost: 200 }
  };
  const divinePower = {
    name: "Болт Перемен",
    type: "psychicPower",
    system: { discipline: "tzeentch", subtype: "", prRequired: 4, cost: 300 }
  };

  const infoTele = sigilliteRunePurchaseInfo(sigillite, telePower);
  assert.equal(infoTele.runeCost, 50);
  assert.equal(infoTele.regularCost, 200);
  assert.equal(infoTele.isRestricted, false);
  assert.equal(infoTele.prOk, true);

  const infoDivNoProm = sigilliteRunePurchaseInfo(sigillite, divinePower);
  assert.equal(infoDivNoProm.runeCost, 100);
  assert.equal(infoDivNoProm.isRestricted, true);
  assert.equal(infoDivNoProm.hasPrometheusFire, false);

  const infoDivProm = sigilliteRunePurchaseInfo(sigPrometheus, divinePower);
  assert.equal(infoDivProm.runeCost, 100);
  assert.equal(infoDivProm.hasPrometheusFire, true);

  // Обычный псайкер — меню не открывается, возвращается true сразу
  let dialogCalled = 0;
  const prevWait = globalThis.foundry.applications.api.DialogV2.wait;
  try {
    globalThis.foundry.applications.api.DialogV2.wait = async () => { dialogCalled++; return "rune"; };
    const d0 = structuredClone(telePower);
    assert.equal(await promptSigillitePsyPurchase(normalPsyker, d0, telePower), true);
    assert.equal(dialogCalled, 0, "У не-Сигиллита меню выбора Руны не показывается");

    // Сигиллит выбирает «Купить как Руну»
    const dRune = structuredClone(telePower);
    assert.equal(await promptSigillitePsyPurchase(sigillite, dRune, telePower), true);
    assert.equal(dialogCalled, 1);
    assert.equal(dRune.system.sigilliteRune, true);
    assert.equal(dRune.system.cost, 50);
    assert.equal(dRune.system.discipline, "telekinesis", "Исходная дисциплина сохраняется");

    // Сигиллит выбирает «Обычная психосила»
    globalThis.foundry.applications.api.DialogV2.wait = async () => "regular";
    const dReg = structuredClone(telePower);
    assert.equal(await promptSigillitePsyPurchase(sigillite, dReg, telePower), true);
    assert.equal(dReg.system.sigilliteRune, false);
    assert.equal(dReg.system.cost, 200);

    // Сигиллит нажимает Отмена
    globalThis.foundry.applications.api.DialogV2.wait = async () => "cancel";
    const dCancel = structuredClone(telePower);
    assert.equal(await promptSigillitePsyPurchase(sigillite, dCancel, telePower), false);
  } finally {
    globalThis.foundry.applications.api.DialogV2.wait = prevWait;
  }

  // Группировка в чарнике: Руна идёт в раздел «Руны Сигиллита», обычная — в «Телекинез»
  const allItems = [
    { id: "p_rune", name: "Огненный Шар / Fireball", type: "psychicPower", system: { discipline: "pyromancy", subtype: "Ярость пламени", prRequired: 2, cost: 50, sigilliteRune: true } },
    { id: "p_reg",  name: "Телекинетический Щит / Force Dome", type: "psychicPower", system: { discipline: "telekinesis", subtype: "Барьеры силы", prRequired: 3, cost: 200, sigilliteRune: false } }
  ];
  const ctx = {};
  applyPsyPowersContext(ctx, sigillite, allItems);
  applyPsykerContext(ctx, sigillite.system);

  assert.equal(ctx.psyker.groups.length, 2);
  assert.equal(ctx.psyker.groups[0].key, SIGILLITE_RUNES_GROUP_KEY);
  assert.equal(ctx.psyker.groups[0].label, SIGILLITE_RUNES_GROUP_LABEL);
  assert.equal(ctx.psyker.groups[0].count, 1);
  assert.equal(ctx.psyker.groups[0].subs[0].label, "Пиромантия");
  assert.equal(ctx.psyker.groups[0].subs[0].items[0].id, "p_rune");

  assert.equal(ctx.psyker.groups[1].key, "telekinesis");
  assert.equal(ctx.psyker.groups[1].label, "Телекинез");
  assert.equal(ctx.psyker.groups[1].count, 1);
  assert.equal(ctx.psyker.groups[1].subs[0].items[0].id, "p_reg");

  // Чипы фильтра разделов на вкладке ПСИ
  assert.deepEqual(ctx.psyker.disciplines.map(d => d.key), [SIGILLITE_RUNES_GROUP_KEY, "telekinesis"]);
  assert.equal(ctx.psyker.multiDisc, true);
});

test("4. Фильтрация Путей Силы в меню манифестации: только пути, открытые талантами и источниками персонажа", () => {
  const bare = makePsyActor();
  assert.deepEqual(getAvailablePsyPaths(bare).map(([k]) => k), [""], "Без талантов/предметов доступен только «— Без Пути —»");

  // Таланты Путей Силы
  const withTalents = makePsyActor({
    items: [
      { type: "talent", name: "Meditation / Медитация" },
      { type: "talent", name: "Corpus Conversion / Телесная Конверсия" },
      { type: "talent", name: "Chosen Victim / Выбранная Жертва" } // не должен ложно открывать Sacrifice
    ]
  });
  assert.deepEqual(getAvailablePsyPaths(withTalents).map(([k]) => k), ["", "meditation", "corpus"]);

  const withDarkTalents = makePsyActor({
    items: [
      { type: "talent", name: "Blasphemous Incantation / Богохульная Инкантация" },
      { type: "talent", name: "Sacrifice / Жертва" }
    ]
  });
  assert.deepEqual(getAvailablePsyPaths(withDarkTalents).map(([k]) => k), ["", "incantation", "sacrifice"]);

  // Сигиллит с FL/SL требованиями (без талантов Meditation/Incantation/Corpus/Sacrifice)
  const sigillite = makePsyActor({
    eliteArchetype: "Последователь Ордена Сигиллитов",
    groupSkills: { scholasticLore: [{ specialty: "Оккультизм", rank: "expert" }] }
  });
  const sigKeys = getAvailablePsyPaths(sigillite).map(([k]) => k);
  assert.ok(sigKeys.includes("sigilliteRunes"), "Сигиллиту доступны Руны Сигиллитов");
  assert.ok(sigKeys.includes("unholy") && sigKeys.includes("personal"), "Occult+30 открывает Нечестивые Символы и Личный Фокус");
  assert.equal(sigKeys.includes("incantation"), false, "Без таланта Blasphemous Incantation Инкантация скрыта");
  assert.equal(sigKeys.includes("meditation"), false, "Без таланта Meditation Медитация скрыта");
  assert.equal(sigKeys.includes("corpus"), false, "Без таланта Corpus Conversion Телесная Конверсия скрыта");
  assert.equal(sigKeys.includes("sacrifice"), false, "Без таланта Sacrifice Жертва скрыта");

  // Имперский санкционированный псайкер с Психофокусом и Пси-Усилителем
  const loyalSanctioned = makePsyActor({
    alignment: "loyalist",
    groupSkills: { commonLore: [{ specialty: "Имперский Культ", rank: "knows" }] },
    items: [
      { type: "talent", name: "Sanctioned Discipline / Санкционированная Дисциплина" },
      { type: "gear", name: "Psy Focus / Психофокус" },
      { type: "implant", name: "Psi-Booster / Пси-Усилитель" }
    ]
  });
  const loyKeys = getAvailablePsyPaths(loyalSanctioned).map(([k]) => k);
  assert.deepEqual(loyKeys, ["", "psychofocus", "escalation", "litany", "holyWard", "imperialChoir"]);

  // Космический Волк и Аэльдари Руны
  const wolf = makePsyActor({ alignment: "loyalist", geneSeed: { chapter: "Космические Волки" } });
  assert.equal(isPsyPathAvailable(wolf, "nativeSoil"), true);
  assert.equal(isPsyPathAvailable(bare, "nativeSoil"), false);

  const farseer = makePsyActor({
    race: "azuriane",
    items: [
      { type: "psychicPower", name: "Судьба", system: { discipline: "runesFateBattle", subtype: "Руна Судьбы: Фортуны" } },
      { type: "gear", name: "Руна Битвы" }
    ]
  });
  assert.equal(isPsyPathAvailable(farseer, "runeFate"), true);
  assert.equal(isPsyPathAvailable(farseer, "runeBattle"), true);
});

function makeStatefulSigillite({ pr = 6, intBonus = 5, groupSkills = {}, items = [], wounds = 14 } = {}) {
  const flags = { "warhammer-dbc": {} };
  const actor = {
    id: "act_sig_1",
    uuid: "Actor.act_sig_1",
    type: "character",
    name: "Архиважниус",
    isOwner: true,
    items,
    system: {
      race: "human",
      alignment: "loyalist",
      eliteArchetype: "Последователь Ордена Сигиллитов",
      isPsyker: true,
      psyker: { rating: pr, currentRating: pr, sustain: 0, class: "bound" },
      characteristics: {
        int: { total: intBonus * 10, bonus: intBonus },
        wp:  { total: 50, bonus: 5 },
        t:   { total: 40, bonus: 4 },
        s:   { total: 35, bonus: 3 },
        ag:  { total: 40, bonus: 4 }
      },
      wounds: { value: wounds, max: wounds, critical: 0 },
      charDamage: { s: 0, ag: 0, wp: 0 },
      experience: { current: 5000, spent: 0, spentElite: 0 },
      groupSkills
    },
    getFlag(ns, k) { return flags[ns]?.[k]; },
    async setFlag(ns, k, v) { (flags[ns] ||= {})[k] = v; return v; },
    async unsetFlag(ns, k) { if (flags[ns]) delete flags[ns][k]; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur = cur[parts[i]] ||= {};
        }
        cur[parts.at(-1)] = v;
      }
      return actor;
    }
  };
  return actor;
}

test("5. Магия Сигиллитов: кнопка «+» (бPR + FL Archeotech до +5) и «Новый бой» (бPR + Rune Calculator до 3×)", () => {
  // Ступени FL (Archeotech): 0 → 1 (+0) → 2 (+10) → 3 (+20) → 4 (+30) → 5 (+30 и Mastery)
  const cases = [
    { specs: [], items: [], expSteps: 0 },
    { specs: [{ specialty: "Археотех", rank: "knows" }], items: [], expSteps: 1 },
    { specs: [{ specialty: "Archeotech", rank: "trained" }], items: [], expSteps: 2 },
    { specs: [{ specialty: "Археотех", rank: "veteran" }], items: [], expSteps: 3 },
    { specs: [{ specialty: "Археотех", rank: "expert" }], items: [], expSteps: 4 },
    {
      specs: [{ specialty: "Археотех", rank: "expert" }],
      items: [{ type: "talent", name: "Mastery / Мастерство", system: { specialization: "Forbidden Lore (Archeotech)" } }],
      expSteps: 5
    },
    { specs: [{ specialty: "Археотех", rank: "master" }], items: [], expSteps: 5 }
  ];
  for (const tc of cases) {
    const a = makeStatefulSigillite({ pr: 6, groupSkills: { forbiddenLore: tc.specs }, items: tc.items });
    assert.equal(flArcheotechSteps(a), tc.expSteps, `steps=${tc.expSteps}`);
    assert.equal(sigilliteTurnGain(a), 6 + tc.expSteps, `turnGain=${6 + tc.expSteps}`);
  }

  // Новый бой: бPR + Rune Calculator (I.b за каждый отдельный талант, но не более 3×)
  const calc = { type: "talent", name: "Rune Calculator / Вычислитель Рун" };
  const lib = { type: "talent", name: "Rune Library / Библиотека Рун" };

  const a0 = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [] });
  assert.equal(sigilliteRuneCalculatorRanks(a0), 0);
  assert.equal(sigilliteStartRunes(a0), 6);

  const a1 = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [calc] });
  assert.equal(sigilliteRuneCalculatorRanks(a1), 1);
  assert.equal(sigilliteStartRunes(a1), 11);

  const a2 = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [calc, calc] });
  assert.equal(sigilliteRuneCalculatorRanks(a2), 2);
  assert.equal(sigilliteStartRunes(a2), 16);

  // 3× с обычным капом 20: 6 + 15 = 21 → упирается в 20
  const a3Cap = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [calc, calc, calc] });
  assert.equal(sigilliteRuneCalculatorRanks(a3Cap), 3);
  assert.equal(sigilliteFirstTurnBonus(a3Cap), 15);
  assert.equal(sigilliteStartRunes(a3Cap), 20);

  // 3× с Rune Library (макс. > 21): ровно 21
  const a3Lib = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [calc, calc, calc, lib] });
  assert.equal(engineMax(a3Lib), 25);
  assert.equal(sigilliteStartRunes(a3Lib), 21);

  // 4 взятых таланта Rune Calculator: строгий лимит 3× (бонус всё равно 15, а не 20)
  const a4Lib = makeStatefulSigillite({ pr: 6, intBonus: 5, items: [calc, calc, calc, calc, lib, lib] });
  assert.equal(sigilliteRuneCalculatorRanks(a4Lib), 3);
  assert.equal(sigilliteFirstTurnBonus(a4Lib), 15);
  assert.equal(sigilliteStartRunes(a4Lib), 21);
});

test("6. Магия Сигиллитов: гейтинг кнопок талантами, стакинг Рунного Удара, тултипы, отмена ПКМ и автовозврат при провале", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevCfg = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const chatLog = [];
  const warns = [];
  try {
    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ actor: actor?.id }),
      create: async (d) => { chatLog.push(d); return d; },
      applyRollMode: (d) => d
    };
    globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
    globalThis.ui = { notifications: { warn: (m) => warns.push(m) } };
    globalThis.game = { settings: { get: () => "publicroll" } };

    // Без талантов — кнопок трат нет, compactSpends = true
    const bareSig = makeStatefulSigillite({ pr: 6 });
    const ctxBare = engineContext(bareSig);
    assert.equal(ctxBare.compactSpends, true);
    assert.equal(ctxBare.gainAmount, 6);
    assert.deepEqual(ctxBare.spends, []);

    // Только Рунный Удар — ровно 1 кнопка, без «+2 эPR» и без ручного «Возврат»
    const onlyStrike = makeStatefulSigillite({
      pr: 6,
      items: [{ type: "talent", name: "Rune Strike / Рунный Удар" }]
    });
    const ctxStrike = engineContext(onlyStrike);
    assert.equal(ctxStrike.spends.length, 1);
    assert.equal(ctxStrike.spends[0].id, "runeStrike");
    assert.equal(ctxStrike.spends[0].i, 0);
    assert.match(ctxStrike.spends[0].tooltip, /Рунный Удар/);

    // Только Импровизированная Руна — индекс 1 сохранён!
    const onlyImp = makeStatefulSigillite({
      pr: 6,
      items: [{ type: "talent", name: "Improvised Rune / Импровизированная Руна" }]
    });
    const ctxImp = engineContext(onlyImp);
    assert.equal(ctxImp.spends.length, 1);
    assert.equal(ctxImp.spends[0].id, "improvisedRune");
    assert.equal(ctxImp.spends[0].i, 1);

    // Оба таланта: стакинг Рунного Удара, отмена ПКМ, автовозврат, Импровизированная Руна
    const fullSig = makeStatefulSigillite({
      pr: 6,
      intBonus: 5,
      wounds: 14,
      items: [
        { type: "talent", name: "Rune Strike / Рунный Удар" },
        { type: "talent", name: "Improvised Rune / Импровизированная Руна" }
      ]
    });
    await setEngineValue(fullSig, 14);

    // 3 клика по Рунному Удару: 14 → 10 → 6 → 2, стаки +1 → +2 → +3 эPR
    await spendEngine(fullSig, 0);
    assert.equal(engineValue(fullSig), 10);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge").psyEpr, 1);

    await spendEngine(fullSig, 0);
    assert.equal(engineValue(fullSig), 6);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge").psyEpr, 2);

    await spendEngine(fullSig, 0);
    assert.equal(engineValue(fullSig), 2);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge").psyEpr, 3);
    assert.equal(engineContext(fullSig).spends[0].badge, "+3 эPR");

    // 4-й клик при остатке 2 Руны — отказ (недостаточно Рун)
    await spendEngine(fullSig, 0);
    assert.equal(engineValue(fullSig), 2);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge").psyEpr, 3);
    assert.equal(warns.length, 1);

    // ПКМ-отмена одного стака: 2 → 6 Рун, +3 → +2 эPR
    const undone = await undoSigilliteRuneStrikeStack(fullSig);
    assert.equal(undone, true);
    assert.equal(engineValue(fullSig), 6);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge").psyEpr, 2);

    // Снятие заряда при манифестации и автовозврат +I.b при провале
    const taken = await takeLoyalEngineCharge(fullSig, "psy");
    assert.equal(taken.sigilliteRuneStrike, true);
    assert.equal(taken.psyEpr, 2);
    assert.equal(fullSig.getFlag("warhammer-dbc", "lengCharge"), undefined);

    const ref1 = await refundSigilliteRuneStrike(fullSig, taken);
    assert.equal(ref1.refunded, 5);
    assert.equal(engineValue(fullSig), 11);

    // Клэмп автовозврата к максимуму (18 + 5 → 20, возвращено 2)
    await setEngineValue(fullSig, 18);
    const ref2 = await refundSigilliteRuneStrike(fullSig, taken);
    assert.equal(ref2.refunded, 2);
    assert.equal(engineValue(fullSig), 20);

    // Импровизированная Руна: 1 непогл. Рана + 1 урона в S, A, W
    await spendEngine(fullSig, 1);
    assert.equal(fullSig.system.wounds.value, 13);
    assert.equal(fullSig.system.charDamage.s, 1);
    assert.equal(fullSig.system.charDamage.ag, 1);
    assert.equal(fullSig.system.charDamage.wp, 1);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.CONFIG = prevCfg;
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
  }
});

test("7. Талант «Заготовленная Руна» (Prepared Rune): скидка −I.b (мин. 1) и гейтинг талантом", () => {
  const noTalent = makeStatefulSigillite({ intBonus: 5, items: [] });
  assert.equal(hasPreparedRuneTalent(noTalent), false);
  const cNo = computeSigilliteRuneCastCost(noTalent, { prRequired: 4 }, { preparedRune: true });
  assert.equal(cNo.baseCost, 8);
  assert.equal(cNo.finalCost, 8);
  assert.equal(cNo.appliedPrepared, false);

  const withTalent = makeStatefulSigillite({
    intBonus: 5,
    items: [{ type: "talent", name: "Prepared Rune / Заготовленная Руна" }]
  });
  assert.equal(hasPreparedRuneTalent(withTalent), true);

  const cOff = computeSigilliteRuneCastCost(withTalent, { prRequired: 4 }, { preparedRune: false });
  assert.equal(cOff.finalCost, 8);
  assert.equal(cOff.appliedPrepared, false);

  const cOn = computeSigilliteRuneCastCost(withTalent, { prRequired: 4 }, { preparedRune: true });
  assert.equal(cOn.baseCost, 8);
  assert.equal(cOn.finalCost, 3);
  assert.equal(cOn.discount, 5);
  assert.equal(cOn.appliedPrepared, true);

  // Нижний порог 1 (цена 4 − I.b 5 → 1)
  const cFloor = computeSigilliteRuneCastCost(withTalent, { prRequired: 2 }, { preparedRune: true });
  assert.equal(cFloor.baseCost, 4);
  assert.equal(cFloor.finalCost, 1);
  assert.equal(cFloor.discount, 3);
});

test("8. Требования элитного архетипа Сигиллита: 4 отдельных лора +30 и зачёт For. Lore (Warp, Daemons and Psykers)+30", () => {
  const sig = TOAD_ELITES.find(e => e.name === "Последователь Ордена Сигиллитов");
  assert.ok(sig);
  assert.match(sig.req, /For\. Lore \(Horus Heresy and Long War\)\+30/);
  assert.match(sig.req, /For\. Lore \(Psykers\)\+30/);
  assert.match(sig.req, /Schol\.Lore \(Legend\)\+30/);
  assert.match(sig.req, /Schol\.Lore \(Occult\)\+30/);

  // 1) Полный комплект с «Варп, Демоны и Псайкеры +30» вместо «Псайкеры +30» → все 4 лора зелёные
  const candidateRu = makeStatefulSigillite({
    pr: 6,
    groupSkills: {
      forbiddenLore: [
        { specialty: "Ересь Хоруса и Долгая Война", rank: "expert" },
        { specialty: "Псайкеры", rank: "trained" }, // +10 недостаточно, но рядом есть составной +30
        { specialty: "Варп, Демоны и Псайкеры", rank: "expert" }
      ],
      scholasticLore: [
        { specialty: "Легенды", rank: "expert" },
        { specialty: "Оккультизм", rank: "expert" }
      ]
    }
  });
  const rowsRu = eliteReqRows(sig, candidateRu);
  const byText = (re) => rowsRu.find(r => re.test(r.text));
  assert.equal(byText(/Horus Heresy and Long War/i)?.ok, true);
  assert.equal(byText(/Psykers/i)?.ok, true);
  assert.equal(byText(/Psykers/i)?.have, "+30");
  assert.equal(byText(/Legend/i)?.ok, true);
  assert.equal(byText(/Occult/i)?.ok, true);

  // 2) Английский «Warp, Daemons and Psykers +30» тоже засчитывает For. Lore (Psykers)+30
  const candidateEn = makeStatefulSigillite({
    pr: 6,
    groupSkills: {
      forbiddenLore: [
        { specialty: "Horus Heresy and Long War", rank: "expert" },
        { specialty: "Warp, Daemons and Psykers", rank: "expert" }
      ],
      scholasticLore: [
        { specialty: "Legend", rank: "expert" },
        { specialty: "Occult", rank: "expert" }
      ]
    }
  });
  const rowsEn = eliteReqRows(sig, candidateEn);
  assert.equal(rowsEn.find(r => /Psykers/i.test(r.text))?.ok, true);
  assert.equal(rowsEn.find(r => /Horus Heresy/i.test(r.text))?.ok, true);

  // 3) Обычный «Варп +30» (без Псайкеров), обычная «Ересь +30» и отсутствие «Оккультизма» → провал
  const partial = makeStatefulSigillite({
    pr: 6,
    groupSkills: {
      forbiddenLore: [
        { specialty: "Ересь", rank: "expert" },
        { specialty: "Варп", rank: "expert" }
      ],
      scholasticLore: [
        { specialty: "Легенды", rank: "expert" }
      ]
    }
  });
  const rowsPartial = eliteReqRows(sig, partial);
  assert.equal(rowsPartial.find(r => /Horus Heresy/i.test(r.text))?.ok, false, "Обычная Ересь не засчитывает Ересь Хоруса и Долгую Войну");
  assert.equal(rowsPartial.find(r => /Psykers/i.test(r.text))?.ok, false, "Обычный Варп без Псайкеров не засчитывает Psykers");
  assert.equal(rowsPartial.find(r => /Legend/i.test(r.text))?.ok, true, "Legend+30 засчитан");
  assert.equal(rowsPartial.find(r => /Occult/i.test(r.text))?.ok, false, "Отсутствующий Occult+30 больше не перекрывается Legend+30");
});

test("9. Путь Силы «Руны Сигиллитов»: совмещение Best.Q Психофокуса, Инкантации, Медитации и Нечестивых Символов (Тауматургии)", () => {
  const actor = makeStatefulSigillite({ pr: 6, intBonus: 5 });
  const thaumPower = {
    name: "Круг Защиты",
    type: "psychicPower",
    system: { discipline: "thaumaturgy", subtype: "Ограждение", testChar: "wp", testMod: 0, prRequired: 3, sigilliteRune: true }
  };

  // Вне пути sigilliteRunes флаги игнорируются
  const subOff = resolveSigilliteSubPaths({ path: "", sigIncantation: true, sigMeditation: true, sigPsychofocus: true, sigUnholy: true });
  assert.equal(subOff.active, false);
  assert.equal(subOff.ePR, 0);
  assert.equal(subOff.testMod, 0);

  // Базовый sigilliteRunes без выбранных под-путей (нет навязанного +20)
  const planBase = computePsyManifestPlan(actor, thaumPower, { path: "sigilliteRunes", mPR: 4, mode: "normal" });
  assert.equal(planBase.fullEPR, 4);
  assert.equal(planBase.pathBaseTestMod, 0);
  assert.equal(planBase.phenMod, 0);
  assert.equal(planBase.threshold, 50 + 4 * 5);
  assert.equal(planBase.PATH.focusTest, undefined);
  assert.equal(planBase.PATH.phenOnly99, true);
  assert.equal(planBase.PATH.perilsMod, -30);

  // Только Best.Q Психофокус
  const planFocus = computePsyManifestPlan(actor, thaumPower, { path: "sigilliteRunes", mPR: 4, mode: "normal", sigPsychofocus: true });
  assert.equal(planFocus.PATH.focusTest, true);
  assert.equal(planFocus.PATH.bestFocus, true);
  assert.match(planFocus.PATH.label, /Best\.Q Психофокус/);

  // Только Инкантация (+1 эPR, +20 к Феноменам)
  const planInc = computePsyManifestPlan(actor, thaumPower, { path: "sigilliteRunes", mPR: 4, mode: "normal", sigIncantation: true });
  assert.equal(planInc.fullEPR, 5);
  assert.equal(planInc.phenMod, 20);
  assert.equal(planInc.threshold, 50 + 5 * 5);

  // Только Медитация (+3 эPR)
  const planMed = computePsyManifestPlan(actor, thaumPower, { path: "sigilliteRunes", mPR: 4, mode: "normal", sigMeditation: true });
  assert.equal(planMed.fullEPR, 7);
  assert.equal(planMed.phenMod, 0);
  assert.equal(planMed.threshold, 50 + 7 * 5);

  // Только Нечестивые Символы (−10, Тауматургия, переброс Феномена)
  const planUnh = computePsyManifestPlan(actor, thaumPower, { path: "sigilliteRunes", mPR: 4, mode: "normal", sigUnholy: true });
  assert.equal(planUnh.fullEPR, 4);
  assert.equal(planUnh.pathBaseTestMod, -10);
  assert.equal(planUnh.threshold, 50 + 4 * 5 - 10);
  assert.equal(planUnh.PATH.unholyPhenReroll, true);

  // Все 4 пути одновременно + попытка Push (понижается до Normal)
  const planAll = computePsyManifestPlan(actor, thaumPower, {
    path: "sigilliteRunes",
    mPR: 4,
    mode: "push",
    sigPsychofocus: true,
    sigIncantation: true,
    sigMeditation: true,
    sigUnholy: true
  });
  assert.equal(planAll.effMode, "normal", "Push для Рун Сигиллитов понижается до Обычного");
  assert.equal(planAll.runeDowngraded, true);
  assert.equal(planAll.fullEPR, 8, "mPR 4 + Инкантация 1 + Медитация 3 = 8");
  assert.equal(planAll.phenMod, 20, "Инкантация +20 к Феноменам");
  assert.equal(planAll.pathBaseTestMod, -10, "Нечестивые Символы −10");
  assert.equal(planAll.threshold, 50 + 8 * 5 - 10, "50 + 40 − 10 = 80");
  assert.equal(planAll.PATH.focusTest, true);
  assert.equal(planAll.PATH.bestFocus, true);
  assert.equal(planAll.PATH.unholyPhenReroll, true);
  assert.equal(planAll.PATH.phenOnly99, true);
  assert.equal(planAll.PATH.perilsMod, -30);
  assert.equal(planAll.sigSub.labels.length, 4);
});

test("10. Печать Малкадора (Вариант А): метрики заполнения SVG, состояния ока, мениск и заряд Рунного Удара", async () => {
  const sig = makeStatefulSigillite({
    pr: 6,
    intBonus: 5,
    items: [{ type: "talent", name: "Rune Strike / Рунный Удар" }]
  });

  // 0 / 20 → пустая печать, мениск скрыт
  await setEngineValue(sig, 0);
  const c0 = engineContext(sig);
  assert.equal(c0.isSigillite, true);
  assert.equal(c0.pct, 0);
  assert.equal(c0.fillH, 0);
  assert.equal(c0.fillY, 126);
  assert.equal(c0.showMeniscus, false);
  assert.equal(c0.sealState, "is-empty");
  assert.deepEqual(c0.pips, [], "У Сигиллита ромбы заменены заполняемой печатью");

  // 6 / 20 (30%) → low, мениск виден
  await setEngineValue(sig, 6);
  const c30 = engineContext(sig);
  assert.equal(c30.pct, 30);
  assert.equal(c30.fillH, 36);
  assert.equal(c30.fillY, 90);
  assert.equal(c30.showMeniscus, true);
  assert.equal(c30.sealState, "is-low");

  // 12 / 20 (60%) → mid, око загорается
  await setEngineValue(sig, 12);
  const c60 = engineContext(sig);
  assert.equal(c60.pct, 60);
  assert.equal(c60.fillH, 72);
  assert.equal(c60.fillY, 54);
  assert.equal(c60.showMeniscus, true);
  assert.equal(c60.sealState, "is-mid");

  // 20 / 20 (100%) → full, мениск скрыт
  await setEngineValue(sig, 20);
  const c100 = engineContext(sig);
  assert.equal(c100.pct, 100);
  assert.equal(c100.fillH, 120);
  assert.equal(c100.fillY, 6);
  assert.equal(c100.showMeniscus, false);
  assert.equal(c100.sealState, "is-full");

  // Активный заряд Рунного Удара → activeStrikeEpr > 0 и упоминание в sealTooltip
  await sig.setFlag("warhammer-dbc", "lengCharge", { sigilliteRuneStrike: true, psyEpr: 2, runeStrikeSpent: 8 });
  const cCharged = engineContext(sig);
  assert.equal(cCharged.activeStrikeEpr, 2);
  assert.match(cCharged.sealTooltip, /\+2 эPR/);
});

test("11. Несколько двигателей у одного персонажа: раздельное хранение lengMap, независимые слоты зарядов и гибридная панель (Вариант 3)", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevCfg = globalThis.CONFIG;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  try {
    globalThis.ChatMessage = {
      getSpeaker: ({ actor }) => ({ actor: actor?.id }),
      create: async (d) => d,
      applyRollMode: (d) => d
    };
    globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
    globalThis.ui = { notifications: { warn: () => {} } };
    globalThis.game = { settings: { get: () => "publicroll" } };

    // Персонаж с ДВУМЯ элитками с двигателями: «Капитан Ордена» (#1) и «Последователь Ордена Сигиллитов» (#2)
    const dual = makeStatefulSigillite({
      pr: 6,
      intBonus: 5,
      items: [{ type: "talent", name: "Rune Strike / Рунный Удар" }]
    });
    dual.id = "act_dual_eng_1";
    dual.system.eliteArchetype = "Капитан Ордена";
    dual.system.eliteArchetypes = [
      { name: "Капитан Ордена", xp: 4000, order: 0 },
      { name: "Последователь Ордена Сигиллитов", xp: 4000, order: 1 }
    ];

    const list = enginesOf(dual);
    assert.equal(list.length, 2, "Оба двигателя найдены без перезаписи");
    assert.equal(list[0].id, "Капитан Ордена");
    assert.equal(list[1].id, SIGILLITE_ENGINE_ID);
    assert.equal(engineOf(dual, SIGILLITE_ENGINE_ID)?.id, SIGILLITE_ENGINE_ID);

    // Обратная совместимость со старым флагом leng: читается только для 1-го двигателя, 2-й независим
    await dual.setFlag("warhammer-dbc", "leng", 3);
    assert.equal(engineValue(dual, "Капитан Ордена"), 3);
    assert.equal(engineValue(dual, SIGILLITE_ENGINE_ID), 0);

    // Запись в 2-й двигатель НЕ затирает 1-й двигатель и его режим
    await setEngineValue(dual, 14, SIGILLITE_ENGINE_ID);
    await setEngineMode(dual, 2, "Капитан Ордена");
    assert.equal(engineValue(dual, "Капитан Ордена"), 3);
    assert.equal(engineMode(dual, "Капитан Ордена"), 2);
    assert.equal(engineValue(dual, SIGILLITE_ENGINE_ID), 14);

    // Независимые слоты зарядов: Рунный Удар (psy) + План: Клин и Молот (atk) НЕ затирают друг друга!
    await spendEngine(dual, 0, SIGILLITE_ENGINE_ID); // 14 → 10 Рун, +1 эPR
    await spendEngine(dual, 1, "Капитан Ордена");    // 3 → 2 Планов, +10 atk, +2 pen
    assert.equal(engineValue(dual, SIGILLITE_ENGINE_ID), 10);
    assert.equal(engineValue(dual, "Капитан Ордена"), 2);

    const chBoth = peekLoyalEngineCharge(dual);
    assert.equal(chBoth.psyEpr, 1);
    assert.equal(chBoth.sigilliteRuneStrike, true);
    assert.equal(chBoth.atkHit, 10);
    assert.equal(chBoth.atkPen, 2);

    // ПКМ-отмена Рунного Удара возвращает 4 Руны Сигиллиту (10 → 14), НЕ трогая Капитана Ордена и его atk-заряд!
    const undone = await undoSigilliteRuneStrikeStack(dual);
    assert.equal(undone, true);
    assert.equal(engineValue(dual, SIGILLITE_ENGINE_ID), 14);
    assert.equal(engineValue(dual, "Капитан Ордена"), 2);
    const chAfterUndo = peekLoyalEngineCharge(dual);
    assert.equal(chAfterUndo.psyEpr, undefined);
    assert.equal(chAfterUndo.atkHit, 10, "Атакующий заряд 1-й элитки сохранился");

    // Снова заряжаем Рунный Удар, снимаем только psy-слот и делаем автовозврат при провале
    await spendEngine(dual, 0, SIGILLITE_ENGINE_ID); // 14 → 10
    const takenPsy = await takeLoyalEngineCharge(dual, "psy");
    assert.equal(takenPsy.sigilliteRuneStrike, true);
    assert.equal(peekLoyalEngineCharge(dual)?.atkHit, 10, "Снятие psy-заряда не трогает atk-заряд");
    const ref = await refundSigilliteRuneStrike(dual, takenPsy);
    assert.equal(ref.refunded, 5);
    assert.equal(engineValue(dual, SIGILLITE_ENGINE_ID), 15, "Автовозврат вернул Руны именно Сигиллиту");
    assert.equal(engineValue(dual, "Капитан Ордена"), 2, "Капитан Ордена не затронут");

    // Снятие оставшегося atk-слота очищает lengCharge
    const takenAtk = await takeLoyalEngineCharge(dual, "atk");
    assert.equal(takenAtk.atkHit, 10);
    assert.equal(peekLoyalEngineCharge(dual), null);

    // Гибридная панель (Вариант 3): табы по умолчанию, переключение вкладки, разворот «⊞ Все»
    const p1 = loyalEnginesPanelContext(dual);
    assert.equal(p1.multi, true);
    assert.equal(p1.count, 2);
    assert.equal(p1.showAll, false);
    assert.equal(p1.activeId, "Капитан Ордена");
    assert.equal(p1.engines[0].isVisible, true);
    assert.equal(p1.engines[1].isVisible, false);

    setLoyalEnginesUiState(dual.id, { activeId: SIGILLITE_ENGINE_ID, showAll: false });
    const p2 = loyalEnginesPanelContext(dual);
    assert.equal(p2.activeId, SIGILLITE_ENGINE_ID);
    assert.equal(p2.engines[0].isVisible, false);
    assert.equal(p2.engines[1].isVisible, true);

    setLoyalEnginesUiState(dual.id, { showAll: true });
    const pAll = loyalEnginesPanelContext(dual);
    assert.equal(pAll.showAll, true);
    assert.equal(pAll.engines[0].isVisible, true);
    assert.equal(pAll.engines[1].isVisible, true);

    // Одиночный двигатель — multi=false (без таб-бара)
    const single = makeStatefulSigillite({ pr: 6 });
    const pSingle = loyalEnginesPanelContext(single);
    assert.equal(pSingle.multi, false);
    assert.equal(pSingle.engines.length, 1);
    assert.equal(pSingle.engines[0].isVisible, true);
    assert.equal(enginesContext(dual).length, 2);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.CONFIG = prevCfg;
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
  }
});
