import test from "node:test";
import assert from "node:assert/strict";

import { ELITE_ARCHETYPES, ELITE_TRAITS_LIBRARY } from "../module/constants/elite-archetypes.mjs";
import { inferMechanicalTraitEffects } from "../module/constants/trait-effects.mjs";
import { RACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { LOYALIST_TALENTS_LIBRARY } from "../module/constants/loyalists.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { TECH_POWERS_LIBRARY } from "../module/constants/tech-powers-library.mjs";
import { cleanNorm } from "../module/helpers/utils.mjs";
import {
  buildStartingTalentPlan,
  createTalentsFromList,
  parseTalentEntry
} from "../module/sheets/character/grant-lists.mjs";
import { EliteBecomeMixin, stripEditorialTraitParens } from "../module/sheets/character/elite-become.mjs";
import { eliteReqRows, eliteCharParts } from "../module/sheets/character/elite-requirements.mjs";
import { applyCreationActorState, applyCreationPostPools, prepareCreationContext } from "../module/sheets/character/creation/apply-actor-state.mjs";
import { CharGenPowersMixin } from "../module/apps/chargen/step-powers.mjs";
import { CharGenFaithMixin } from "../module/apps/chargen/step-faith.mjs";
import { CharGenDraftStorageMixin } from "../module/apps/chargen/draft-storage.mjs";
import { computeStepBlocker } from "../module/apps/chargen/choice-helpers.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";

function makeMockActor(overrides = {}) {
  const sys = JSON.parse(JSON.stringify(SYSTEM_DEFAULTS.Actor.character));
  Object.assign(sys, overrides.system || {});
  const items = [];
  let seq = 1;
  const getByPath = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
  const setByPath = (obj, path, val) => {
    const parts = path.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts.at(-1)] = val;
  };
  const wrapItem = (raw) => {
    const it = JSON.parse(JSON.stringify(raw));
    it.id = it._id || `item-${seq++}`;
    it._id = it.id;
    it.flags ||= {};
    it.getFlag = (ns, k) => getByPath(it.flags?.[ns] || {}, k);
    it.toObject = () => JSON.parse(JSON.stringify(it));
    it.update = async (patch) => {
      for (const [k, v] of Object.entries(patch || {})) setByPath(it, k, v);
      return it;
    };
    return it;
  };
  const actor = {
    id: overrides.id || "act-test",
    uuid: overrides.uuid || "Actor.act-test",
    name: overrides.name || "Астропат Тест",
    type: "character",
    system: sys,
    _source: { system: sys },
    flags: {},
    items,
    getFlag: (ns, k) => getByPath(actor.flags?.[ns] || {}, k),
    setFlag: async (ns, k, v) => { actor.flags[ns] ||= {}; setByPath(actor.flags[ns], k, v); },
    update: async (patch) => {
      for (const [k, v] of Object.entries(patch || {})) setByPath(actor, k, v);
      return actor;
    },
    createEmbeddedDocuments: async (_type, arr) => {
      const created = arr.map(wrapItem);
      items.push(...created);
      return created;
    },
    updateEmbeddedDocuments: async (_type, arr) => {
      for (const patch of arr) {
        const it = items.find(x => x.id === patch._id);
        if (!it) continue;
        for (const [k, v] of Object.entries(patch)) {
          if (k === "_id") continue;
          setByPath(it, k, v);
        }
      }
      return arr;
    },
    deleteEmbeddedDocuments: async (_type, ids) => {
      const idSet = new Set(ids);
      for (let i = items.length - 1; i >= 0; i--) {
        if (idSet.has(items[i].id)) items.splice(i, 1);
      }
      return ids;
    }
  };
  return actor;
}

function withMockPacks(fn) {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const mkPack = (collection, docs) => ({
    collection,
    getDocuments: async () => docs.map((d, i) => ({
      ...d,
      id: d._id || `${collection}-${i}`,
      _id: d._id || `${collection}-${i}`,
      toObject: () => JSON.parse(JSON.stringify(d))
    })),
    getIndex: async () => docs.map((d, i) => ({ _id: d._id || `${collection}-${i}`, name: d.name }))
  });
  const packs = new Map([
    ["warhammer-dbc.talents", mkPack("warhammer-dbc.talents", [...TALENT_LIBRARY, ...LOYALIST_TALENTS_LIBRARY])],
    ["warhammer-dbc.traits", mkPack("warhammer-dbc.traits", [...TRAIT_LIBRARY, ...ELITE_TRAITS_LIBRARY])],
    ["warhammer-dbc.psychic-powers", mkPack("warhammer-dbc.psychic-powers", PSYCHIC_POWERS_LIBRARY)],
    ["warhammer-dbc.tech-powers", mkPack("warhammer-dbc.tech-powers", TECH_POWERS_LIBRARY)]
  ]);
  globalThis.game = { packs, user: { id: "gm", isGM: true } };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async () => ({}) };
  return Promise.resolve().then(fn).finally(() => {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  });
}

test("1. Элитки Астропата (Мастер Хора, Астропат-Трансцендент, Боевой Астропат) выдают Psy Rating, поднимают бPR и чисто откатываются", async () => {
  await withMockPacks(async () => {
    const actor = makeMockActor({
      system: {
        race: "human", archetype: "Астропат", alignment: "loyalist",
        isPsyker: true, psyker: { class: "bound", rating: 2, sustain: 0, currentRating: 2 }
      }
    });
    // Уже есть 2 стартовых Psy Rating
    await createTalentsFromList(actor, ["Psy Rating (×2)"], "Астропат");
    assert.equal(actor.items.filter(i => /^Psy Rating\b/i.test(i.name)).length, 2, "Стартовый Астропат получает ровно 2 таланта Psy Rating");

    const sheet = Object.assign(Object.create(EliteBecomeMixin.prototype), {
      actor,
      _applyStartingTalents: (raw, src, picks, opts) => createTalentsFromList(actor, raw.flatMap(r => r), src, opts),
      _grantMechanicusImplants: async () => 0
    });
    // Подключаем реальный applyStartingTalents через buildStartingTalentPlan + createTalentsFromList
    const { applyStartingTalents } = await import("../module/sheets/character/grant-lists.mjs");
    sheet._applyStartingTalents = (raw, src, picks, opts) => applyStartingTalents(sheet, raw, src, picks ?? [], opts);

    // Берём Мастера Хора → бPR 2 → 3
    const masterChoir = ELITE_ARCHETYPES.find(e => e.name === "Мастер Хора");
    await sheet._applyElite(masterChoir, { grant: true, xp: true, mode: "add" }, eliteCharParts(masterChoir.charBonus), []);
    assert.equal(actor.system.psyker.rating, 3, "Мастер Хора обязан поднять бPR с 2 до 3");
    assert.equal(actor.items.filter(i => /^Psy Rating\b/i.test(i.name)).length, 3, "Должен добавиться 3-й талант Psy Rating");
    const ironDisc = actor.items.find(i => /^Iron Discipline\b/i.test(i.name));
    assert.ok(ironDisc, "Iron Discipline выдан");
    assert.equal(ironDisc.system.specialization, "", "Библиографическая ссылка (корбук, стр. 90) не должна попадать в specialization");
    assert.ok(actor.items.some(i => /^Chorister\b/i.test(i.name)), "Chorister выдан");

    // Добавляем Астропата-Трансцендента → бPR 3 → 4 и Unnatural W (+1) (НЕ rating 110!)
    const trans = ELITE_ARCHETYPES.find(e => e.name === "Астропат-Трансцендент");
    await sheet._applyElite(trans, { grant: true, xp: true, mode: "add" }, eliteCharParts(trans.charBonus), [trans.freeTraits]);
    assert.equal(actor.system.psyker.rating, 4, "Астропат-Трансцендент обязан поднять бPR с 3 до 4");
    const unW = actor.items.find(i => i.type === "trait" && /Unnatural W/i.test(i.name));
    assert.ok(unW, "Unnatural W (+1) должен быть выдан");
    assert.equal(unW.system.effects.charBonusStat, "wp");
    assert.equal(unW.system.effects.charBonusValue, 1, "Unnatural W обязан давать +1, а не 110 со стр. 110");
    assert.equal(unW.system.rating, 1);

    // Откат Астропата-Трансцендента возвращает бPR 4 → 3
    await sheet._revokeElite("Астропат-Трансцендент");
    assert.equal(actor.system.psyker.rating, 3, "Откат элитки обязан вернуть бPR обратно с 4 до 3");
    assert.equal(actor.items.filter(i => /^Psy Rating\b/i.test(i.name)).length, 3);

    // Боевой Астропат автоматически выдаёт Mind Link (бесплатно)
    const battleAstro = ELITE_ARCHETYPES.find(e => e.name === "Боевой Астропат");
    await sheet._applyElite(battleAstro, { grant: true, xp: true, mode: "add" }, eliteCharParts(battleAstro.charBonus), []);
    const mindLink = actor.items.find(i => i.type === "psychicPower" && /^Mind Link\b/i.test(i.name));
    assert.ok(mindLink, "Боевой Астропат обязан автоматически выдать Mind Link");
    assert.equal(mindLink.system.cost, 0);
  });
});

test("2. Все 151 элитки, базовые архетипы и расы: парсер талантов не теряет реальные таланты и корректно стекает Psy Rating / Sound Constitution", async () => {
  const allLib = new Map();
  for (const d of [...TALENT_LIBRARY, ...LOYALIST_TALENTS_LIBRARY]) {
    allLib.set(cleanNorm(d.name.split("/")[0]), d.name);
  }
  const traitNames = new Set(["fanatic", "unnatural senses", "warp sight"]);
  for (const e of ELITE_ARCHETYPES) {
    if (!e.freeTalents) continue;
    const plan = await buildStartingTalentPlan([e.freeTalents]);
    const all = [...plan.fixed, ...plan.choices.flatMap(c => c.type === "or" ? c.options : [c.base])];
    for (const tok of all) {
      if (/^\s*\+?\d[\d\s]*(?:xp|хр|опыта)/i.test(tok)) continue;
      const p = parseTalentEntry(tok);
      if (traitNames.has(p.canonical)) continue;
      assert.ok(
        allLib.has(p.canonical) || allLib.has(cleanNorm(p.baseName)),
        `Элитка «${e.name}»: не найден талант ${JSON.stringify(tok)} (base=${p.baseName})`
      );
      assert.ok(!/(?:корбук|глава|стр\.)/i.test(p.spec), `Элитка «${e.name}»: цитата попала в spec: ${p.spec}`);
    }
  }
  // Проверяем Ведьму (Las/SP/Shock), Пустотника (Melee/Ranged), Аколита (Hatred ... или ...), Арлекина (Bastion of Iron Will / Оплот Железной Воли)
  const witchPlan = await buildStartingTalentPlan([ARCHETYPES.witch.talents]);
  const wtChoice = witchPlan.choices.find(c => c.raw.includes("Las/SP/Shock"));
  assert.deepEqual(wtChoice?.options, ["Weapon Training (Las)", "Weapon Training (SP)", "Weapon Training (Shock)"]);

  const voidPlan = await buildStartingTalentPlan([ARCHETYPES.loyal14.talents]);
  assert.ok(voidPlan.fixed.includes("Weapon Training (Las, Solid Projectile, Primary)"), "Пустотник должен сохранять фиксированные группы Weapon Training рядом с «любые 1»");
  assert.equal(voidPlan.special.length, 0, "Альтернативы с «или» у Пустотника не должны попадать в special");
  const twwChoice = voidPlan.choices.find(c => c.raw.includes("Two Weapon Wielder"));
  assert.deepEqual(twwChoice?.options, ["Ambidextrous", "Two Weapon Wielder (Melee)", "Two Weapon Wielder (Ranged)"]);
  const resInfo = voidPlan.fixedInfo.find(i => i.raw === "Resistance (Cold)");
  assert.ok(resInfo?.benefit?.length > 10, "describeTalentEntry должен находить описание таланта со специализацией в скобках");

  const guardPlan = await buildStartingTalentPlan([ARCHETYPES.loyal02.talents]);
  assert.ok(guardPlan.fixed.includes("Weapon Training (Las, Primary, Solid Projectile)"), "Гвардеец не должен терять фиксированные группы Weapon Training");
  assert.ok(guardPlan.choices.some(c => c.type === "wild" && c.base === "Weapon Training" && c.count === 2));

  const hqPlan = await buildStartingTalentPlan(RACES.harlequin.talents);
  assert.equal(hqPlan.choices.length, 0, "Двуязычный талант Арлекина не должен превращаться в выбор «или»");
  assert.equal(hqPlan.fixed.length, 1);

  // Гвардия Смерти (XIV): 4× Sound Constitution создают 4 предмета, а повторный прогон идемпотентен
  await withMockPacks(async () => {
    const dg = makeMockActor();
    const added1 = await createTalentsFromList(dg, ["Sound Constitution", "Sound Constitution", "Sound Constitution", "Sound Constitution"], "Гвардия Смерти");
    assert.equal(added1, 4, "Sound Constitution ×4 обязан создать 4 предмета");
    const added2 = await createTalentsFromList(dg, ["Sound Constitution", "Sound Constitution", "Sound Constitution", "Sound Constitution"], "Гвардия Смерти", { idempotentStackable: true });
    assert.equal(added2, 0, "Повторный прогон создания должен быть идемпотентен");
  });
});

test("3. Механические трейты элиток: Unnatural (корбук, стр. 110), Machine (14), Fear (1), Flyer (12) и Drukhari elite.traits", async () => {
  await withMockPacks(async () => {
    const actor = makeMockActor();
    const sheet = Object.assign(Object.create(EliteBecomeMixin.prototype), { actor });
    const traitDocs = TRAIT_LIBRARY.map(t => ({ ...t, toObject: () => JSON.parse(JSON.stringify(t)) }));

    // Облитератор: Machine (14) должен давать AP 14, а не хардкод 3
    const mach = sheet._eliteTraitData("Machine (14)", traitDocs, {});
    assert.equal(mach.system.effects.armourAll, 14);
    assert.equal(mach.system.effects.machine, 14);

    // Виндикар: Unnatural BS (+2) (корбук, стр. 110) → +2 BS, НЕ rating 110
    const vind = sheet._eliteTraitData("Unnatural BS (+2) (корбук, стр. 110)", traitDocs, {});
    assert.equal(vind.system.effects.charBonusStat, "bs");
    assert.equal(vind.system.effects.charBonusValue, 2);
    assert.equal(vind.system.rating, 2);

    // Атраментар: Fear (1) (все Трейты...) → fearRating 1
    const fear = sheet._eliteTraitData("Fear (1) (все Трейты и Таланты архетипа действуют только в терминаторском доспехе)", traitDocs, {});
    assert.equal(fear.system.effects.fearRating, 1);

    // Крылатый Ужас: Flyer (12) (сросшийся ранец...) → flyer 12
    const flyer = sheet._eliteTraitData("Flyer (12) (сросшийся ранец не требует топлива)", traitDocs, {});
    assert.equal(flyer.system.effects.flyer, 12);
    assert.equal(flyer.system.rating, 12);

    // Благословлённый: Blessed (глава IV: +1 к максимуму Очков Судьбы...) не получает ложный rating
    const blessed = sheet._eliteTraitData("Blessed (глава IV: +1 к максимуму Очков Судьбы)", traitDocs, {});
    assert.equal(stripEditorialTraitParens("Blessed (глава IV: +1 к максимуму Очков Судьбы)").text, "Blessed");
    assert.equal(blessed.system.rating || 0, 0);

    // Drukhari elite.traits теперь имеют заполненные effects вместо пустого FX0
    const succubus = inferMechanicalTraitEffects("Unnatural WS, A (+2) / Сверхъест. WS и Ловкость");
    assert.deepEqual(succubus.effects.charBonuses, [{ stat: "ws", value: 2 }, { stat: "ag", value: 2 }]);
    const archon = inferMechanicalTraitEffects("Unnatural F, I, W (+2) / Сверхъест. Общительность, Интеллект, Воля");
    assert.deepEqual(archon.effects.charBonuses, [{ stat: "fel", value: 2 }, { stat: "int", value: 2 }, { stat: "wp", value: 2 }]);
    const nightDaemon = inferMechanicalTraitEffects("Daemonic (+3) / Демонический");
    assert.equal(nightDaemon.effects.charBonusStat, "t");
    assert.equal(nightDaemon.effects.charBonusValue, 3);
  });
});

test("4. Проверка требований элиток: For.Lore / Schol.Lore / Com.Lore, «характеристики», «влияние», «Порча (Cor) не выше 20», «Все характеристики от 30»", () => {
  const actor = makeMockActor({
    system: {
      characteristics: {
        ws: { total: 45 }, bs: { total: 40 }, s: { total: 35 }, t: { total: 35 },
        ag: { total: 40 }, int: { total: 50 }, per: { total: 45 }, wp: { total: 60 },
        fel: { total: 45 }, inf: { total: 35 }
      },
      corruption: { value: 15 },
      psyker: { rating: 6 },
      isPsyker: true,
      experience: { current: 5000, spent: 5000, spentElite: 0 },
      groupSkills: {
        forbiddenLore: [{ specialty: "Варп", rank: "trained" }],
        scholasticLore: [{ specialty: "Оккультизм", rank: "trained" }]
      }
    }
  });
  const rows = eliteReqRows({
    req: "For.Lore (Warp)+10, Schol.Lore (Occult)+10, характеристики WS 40, влияние Inf 30, Порча (Cor) не выше 20, Все характеристики (кроме Cor и Inf) от 30, 3000 xp (2500 для Истиннорождённого)"
  }, actor);
  assert.equal(rows.length, 7);
  for (const r of rows) {
    assert.equal(r.ok, true, `Требование «${r.text}» должно проверяться как ok=true, получено ${r.ok}`);
  }
});

test("5. Мастер создания: базовый бPR Астропата/Ведьмы, Безумие Предсказания, Кровь Святого (Вера), Психосилы лоялиста и восстановление черновика Аэльдари", async () => {
  // 5a. applyCreationPostPools выставляет PR 2 для Астропата и PR 3 для Ведьмы даже без хуков
  const astro = makeMockActor();
  const sheetA = {
    actor: astro,
    _resolveCreation: ({ raceKey, archKey }) => ({ race: RACES[raceKey], arch: ARCHETYPES[archKey], sub: null, past: null, pastKey: "" }),
    _creationCharSum: () => ({ ws: 25, bs: 25, s: 25, t: 25, ag: 25, int: 25, per: 25, wp: 30, fel: 25, inf: 19 }),
    _rollWoundsFormula: async () => 10
  };
  const ctxA = prepareCreationContext(sheetA, {
    raceKey: "human", archKey: "loyal11", alignment: "loyalist",
    divination: { id: "test", name: "Test", autoApply: true, fx: { insanity: 4 } }
  });
  await applyCreationActorState(sheetA, ctxA);
  assert.equal(astro.system.insanity.value, 4, "divFx.insanity должен применяться и для не-Аэльдари");
  await applyCreationPostPools(sheetA, ctxA, { rolledRaceFate: null });
  assert.equal(astro.system.psyker.rating, 2, "Базовый Астропат обязан стартовать с бPR 2");

  // 5b. Психосилы лоялиста: Астропат не заблокирован квотой, а Хаос-колдовство скрыто от лоялиста
  const psyApp = Object.assign(Object.create(CharGenPowersMixin.prototype), {
    S: { raceKey: "human", subKey: "", archKey: "loyal11", align: "loyalist", ynnariPast: "", psyPicks: [] },
    actor: astro,
    resolved: { race: RACES.human, past: null, sub: null, arch: ARCHETYPES.loyal11 },
    arch: ARCHETYPES.loyal11,
    _trainingPlan: { talentPlan: { special: ["1000 xp на Психосилы (не менее 500 xp в Телепатию или Астропатию)"], fixed: [], choices: [] }, talentNotes: [] }
  });
  assert.equal(psyApp._psyDisciplineLimit(), null, "Квота «не менее 500 xp...» не должна отрезать остальные дисциплины");
  assert.equal(psyApp._startingPsyRating(), 2);
  await withMockPacks(async () => {
    await psyApp._preparePsyPowers();
    assert.ok(psyApp._psyOptions.some(o => o.discipline === "Телепатия"), "Астропат видит Телепатию");
    assert.ok(psyApp._psyOptions.some(o => o.discipline === "Тауматургия"), "Астропат видит Тауматургию (Астропатию)");
    assert.ok(psyApp._psyOptions.some(o => o.discipline === "Прорицание"), "Астропат видит и другие фундаментальные дисциплины");
    assert.ok(!psyApp._psyOptions.some(o => o.discipline === "Колдовство" || o.discipline === "Высшее Колдовство"), "Лоялист не должен видеть Хаос-Колдовство");
  });

  // 5c. Кровь Святого (saintBlood) без Imperial Creed: этап Веры доступен для выбора стартового Чуда I Круга и не блокирует Традицией/Молитвами
  const sbApp = Object.assign(Object.create(CharGenFaithMixin.prototype), {
    S: { raceKey: "human", subKey: "saintBlood", archKey: "loyal02", align: "loyalist", faith: "", patronSaint: "", prayers: [], miracle: "", loyOrigin: "", legion: "", cultLegion: "" },
    actor: makeMockActor(),
    resolved: { race: RACES.human, past: null, sub: SUBRACE_DATA.saintBlood, arch: ARCHETYPES.loyal02 },
    _noAlign: () => false,
    _aeldariBundle: () => ({ choiceSpecs: [], archChoiceSpecs: [], subChoiceSpecs: [] }),
    _homeworldFx: () => ({ skills: [], unresolved: [] })
  });
  assert.equal(sbApp._hasFaithTradition(), false);
  assert.equal(sbApp._faithEligible(), true, "Кровь Святого обязана открывать этап Веры для выбора стартового Чуда");
  assert.equal(computeStepBlocker(sbApp, 4), "Выберите стартовое Чудо Веры");
  sbApp.S.miracle = "mir-1";
  assert.equal(computeStepBlocker(sbApp, 4), "", "После выбора Чуда этап Веры не должен требовать Традицию/Молитвы без Imperial Creed");

  // 5d. Аэльдари с выключенными Стремлениями всё равно проверяет незаполненный выбор Предсказания
  const aelDivApp = {
    S: { raceKey: "azuriane", aelAspirationsEnabled: false },
    _aeldariBundle: () => ({ choiceSpecs: [], archChoiceSpecs: [], subChoiceSpecs: [] }),
    _aspirationFx: () => ({ unresolved: [] }),
    _divinationFx: () => ({ unresolved: [{ reason: "выберите характеристику" }] })
  };
  assert.match(computeStepBlocker(aelDivApp, 5), /Предсказание/);

  // 5e. draft-storage читает сохранённые system.world / system.band напрямую из system (не только system.bio)
  const aelActor = makeMockActor({ system: { race: "azuriane", world: "ultwe", band: "crowSpirits" } });
  const draftApp = Object.assign(Object.create(CharGenDraftStorageMixin.prototype), {
    actor: aelActor,
    _newSets: () => {}
  });
  draftApp._resetState();
  assert.equal(draftApp.S.aelWorld, "ultwe");
  assert.equal(draftApp.S.aelBand, "crowSpirits");
});
