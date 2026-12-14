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
  getAvailablePsyPaths,
  isPsyPathAvailable,
  isSigilliteFollower,
  sigilliteRunePurchaseInfo
} from "../module/sheets/character/psy-rules.mjs";
import { promptSigillitePsyPurchase } from "../module/sheets/character/psy-dialog.mjs";
import { applyPsyPowersContext, applyPsykerContext } from "../module/sheets/helpers/powers.mjs";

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
