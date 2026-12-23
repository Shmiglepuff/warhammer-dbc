// tests/witch-fastlearner-transfer.test.mjs
// Регрессионные тесты:
// 1. Стартовая Порча Ведьмы (3d5), Псайкера-ренегата (2d5) и Колдуна (1d10) + бросок в CharGen.
// 2. Трейт Fast Learner (Ловит на Лету): стартовый опыт, производный %, выдача опыта на листе, в Пульте ГМа и Даунтайме.
// 3. Перенос Карты Сектора и Паутины между мирами (экспорт/импорт JSON, ремап ID актёров/тел, 3D-диорамы, инварианты).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { renderWebwayTopbar } from "../module/apps/sector/webway/webway-inspector.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { RACES } from "../module/constants/races.mjs";
import { SPLICE_ADAPTATIONS } from "../module/constants/splice-adaptations.mjs";
import { RaceLegionCreationMixin } from "../module/sheets/character/creation/race-legion.mjs";
const _rollWoundsFormula = RaceLegionCreationMixin.prototype._rollWoundsFormula.bind(RaceLegionCreationMixin.prototype);
import { prepareCreationContext, applyCreationActorState } from "../module/sheets/character/creation/apply-actor-state.mjs";
import {
  parseFastLearnerTraitPct,
  fastLearnerPctFromTraits,
  fastLearnerPctFromActor,
  fastLearnerPctFromCreation,
  applyFastLearnerXp
} from "../module/constants/fast-learner.mjs";
import { prepareSkillsAndXp } from "../module/data/derived/character/skills-and-xp.mjs";
import { grantAward } from "../module/apps/gm-console/adapter.mjs";
import {
  SECTOR_TRANSFER_FORMAT,
  SECTOR_TRANSFER_VERSION,
  collectReferencedActorIds,
  serializeStarSystemActor,
  buildSectorTransferBundle,
  summarizeTransferBundle,
  parseSectorTransferPayload,
  remapWebwayForWorld,
  mergeWebwayForTransfer,
  remapAtlasForWorld,
  planWebwayImport,
  planSectorImport,
  prepareSystemActorCreateData
} from "../module/apps/sector/sector-transfer.mjs";
import { VAULT_OF_THOUSAND_PATHS_NAME, isVaultOfThousandPaths } from "../module/apps/sector/webway/webway-model.mjs";
import { orderedIds, readAtlasFromEnvelope } from "../module/apps/sector/atlas-envelope.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function makeMockCreationActor({ startTotal = 0, flags = {} } = {}) {
  const actor = {
    id: "actor-test-1",
    name: "Испытуемый",
    type: "character",
    items: [],
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      race: "",
      archetype: "",
      alignment: "heretic",
      characteristics: {
        ws: { base: 20, total: 20 }, bs: { base: 20, total: 20 },
        s:  { base: 20, total: 20 }, t:  { base: 20, total: 20 },
        ag: { base: 20, total: 20 }, int:{ base: 20, total: 20 },
        per:{ base: 20, total: 20 }, wp: { base: 20, total: 20 },
        fel:{ base: 20, total: 20 }, inf:{ base: 20, total: 20 }
      },
      wounds: { value: 0, max: 0 },
      fate: { value: 0, max: 0 },
      corruption: { value: 0 },
      insanity: { value: 0 },
      infamyPoints: 0,
      experience: { total: startTotal, spent: 0, current: startTotal },
      aptitudes: [],
      bio: { homeworld: "", subrace: "" },
      psyker: { class: "unbound", rating: 0, currentRating: 0 }
    },
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return this;
    }
  };
  const sheet = Object.assign(Object.create(RaceLegionCreationMixin.prototype), {
    actor,
    _resolveCreation({ raceKey, subraceKey, archKey }) {
      const race = RACES[raceKey] || RACES.human;
      const sub = subraceKey ? (race.subraces?.[subraceKey] || null) : null;
      const arch = archKey ? (ARCHETYPES[archKey] || null) : null;
      return { race, arch, sub, past: null, pastKey: "" };
    }
  });
  return { actor, sheet };
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. ВЕДЬМА И СТАРТОВАЯ ПОРЧА ПСАЙКЕРОВ (DoomBC Core, стр. 16, 21)
// ═══════════════════════════════════════════════════════════════════════════

test("Witch, Renegade Psyker, and Sorcerer have canonical dice starting corruption formulas", () => {
  assert.equal(ARCHETYPES.witch.startCor, "3d5");
  assert.equal(ARCHETYPES.renegadePsyker.startCor, "2d5");
  assert.equal(ARCHETYPES.sorcerer.startCor, "1d10");

  assert.match(ARCHETYPES.witch.trait.benefit, /3d5\s*Cor/i);
  assert.match(ARCHETYPES.renegadePsyker.trait.benefit, /2d5\s*Cor/i);
  assert.match(ARCHETYPES.sorcerer.trait.benefit, /1d10\s*Cor/i);
});

test("_rollWoundsFormula rolls 3d5 / +3d5 / 3к5 in range [3..15] and does not stick at 3", async () => {
  const results = [];
  for (let i = 0; i < 40; i++) {
    const v = await _rollWoundsFormula(i % 3 === 0 ? "+3d5" : i % 3 === 1 ? "3к5" : "3d5");
    assert.ok(Number.isInteger(v) && v >= 3 && v <= 15, `Unexpected 3d5 roll: ${v}`);
    results.push(v);
  }
  const unique = new Set(results);
  assert.ok(unique.size >= 3, `Expected varied 3d5 rolls, got only: ${[...unique].join(",")}`);
  assert.ok(results.some(v => v > 3), "3d5 must not always return 3");
});

test("applyCreationActorState applies pre-rolled or auto-rolled 3d5 corruption for Witch", async () => {
  const { actor: a1, sheet: s1 } = makeMockCreationActor();
  const ctx1 = prepareCreationContext(s1, {
    raceKey: "human",
    alignment: "heretic",
    archKey: "witch",
    startingXp: 4000,
    archCorRollValue: 12
  });
  const res1 = await applyCreationActorState(s1, ctx1);
  assert.equal(res1.rolledStartCor, 12);
  assert.equal(a1.system.corruption.value, 12);

  const { actor: a2, sheet: s2 } = makeMockCreationActor();
  const ctx2 = prepareCreationContext(s2, {
    raceKey: "human",
    alignment: "heretic",
    archKey: "witch",
    startingXp: 4000
  });
  const res2 = await applyCreationActorState(s2, ctx2);
  assert.ok(res2.rolledStartCor >= 3 && res2.rolledStartCor <= 15, `Auto-rolled Witch Cor out of range: ${res2.rolledStartCor}`);
  assert.equal(a2.system.corruption.value, res2.rolledStartCor);
});

test("CharGen step-align-loyalist exposes interactive starting corruption roll UI", () => {
  const src = fs.readFileSync(path.join(ROOT, "module/apps/chargen/step-align-loyalist.mjs"), "utf8");
  assert.match(src, /data-act="arch-roll-cor"/);
  assert.match(src, /data-arch-cor-val/);
});

// ═══════════════════════════════════════════════════════════════════════════
//  2. FAST LEARNER (ЛОВИТ НА ЛЕТУ) — СТАРТОВЫЙ ОПЫТ И СЕССИОННЫЕ НАГРАДЫ
// ═══════════════════════════════════════════════════════════════════════════

test("parseFastLearnerTraitPct parses positive, negative, Russian, and benefit-only Fast Learner traits", () => {
  assert.equal(parseFastLearnerTraitPct({ name: "Fast Learner (25)", system: { rating: "25" } }), 25);
  assert.equal(parseFastLearnerTraitPct({ name: "Fast Learner (–25)", system: {} }), -25);
  assert.equal(parseFastLearnerTraitPct({ name: "Ловит на Лету (20)", system: {} }), 20);
  assert.equal(parseFastLearnerTraitPct({ name: "Fast Learner", system: { benefit: "Увеличивает получаемый опыт на 15%." } }), 15);
  assert.equal(parseFastLearnerTraitPct({ name: "Ловит на лету", system: { rating: "-10" } }), -10);
  assert.equal(parseFastLearnerTraitPct({ name: "Amphibious", system: { rating: "10" } }), 0);

  assert.equal(fastLearnerPctFromTraits([
    { name: "Fast Learner (25)", system: { rating: "25" } },
    { name: "Fast Learner (–25)", system: { rating: "-25" } }
  ]), 0);
});

test("fastLearnerPctFromCreation resolves Human, Beastman, Ratling, Harpy, Squat, Replicant, Splice adaptations, Naga, and Astartes", () => {
  assert.equal(fastLearnerPctFromCreation({ raceKey: "human", race: RACES.human }), 25);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "beastman", race: RACES.beastman }), 20);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "ratling", race: RACES.ratling }), 15);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "harpy", race: RACES.harpy }), 15);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "squat", race: RACES.squat }), 10);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "replicant", race: RACES.replicant }), 10);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "naga", race: RACES.naga }), 0);
  const [e1, e2, e3] = SPLICE_ADAPTATIONS.slice(0, 3).map(a => a.key);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "splice", race: RACES.splice, spliceAdaptations: { base: {}, extras: [] } }), 15);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "splice", race: RACES.splice, spliceAdaptations: { base: {}, extras: [e1] } }), 10);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "splice", race: RACES.splice, spliceAdaptations: { base: {}, extras: [e1, e2] } }), 5);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "splice", race: RACES.splice, spliceAdaptations: { base: {}, extras: [e1, e2, e3] } }), 0);
  assert.equal(fastLearnerPctFromCreation({ raceKey: "astartes", race: RACES.astartes }), 0);
});

test("applyFastLearnerXp scales positive XP gains and leaves negative deductions untouched", () => {
  assert.deepEqual(applyFastLearnerXp(4000, 25), { base: 4000, pct: 25, bonus: 1000, total: 5000 });
  assert.deepEqual(applyFastLearnerXp(300, 25), { base: 300, pct: 25, bonus: 75, total: 375 });
  assert.deepEqual(applyFastLearnerXp(300, -25), { base: 300, pct: -25, bonus: -75, total: 225 });
  assert.deepEqual(applyFastLearnerXp(-200, 25), { base: -200, pct: 25, bonus: 0, total: -200 });
  assert.deepEqual(applyFastLearnerXp(500, 0), { base: 500, pct: 0, bonus: 0, total: 500 });
});

test("CharGen applyCreationActorState applies Fast Learner to starting XP idempotently and preserves session XP", async () => {
  const { actor, sheet } = makeMockCreationActor();

  // 1) Свежее создание Человека (Fast Learner 25%): 4000 -> 5000 XP
  const ctx1 = prepareCreationContext(sheet, { raceKey: "human", alignment: "loyalist", archKey: "desperado", startingXp: 4000 });
  const r1 = await applyCreationActorState(sheet, ctx1);
  assert.equal(r1.fastLearnerPct, 25);
  assert.equal(r1.fastLearnerXpBonus, 1000);
  assert.equal(actor.system.experience.total, 5000);
  assert.equal(actor.getFlag("warhammer-dbc", "fastLearnerStartXpBonus"), 1000);
  assert.equal(actor.getFlag("warhammer-dbc", "creationBaseStartXp"), 4000);

  // 2) Повторный запуск создания с теми же 4000 НЕ должен начислять +25% повторно
  const ctx2 = prepareCreationContext(sheet, { raceKey: "human", alignment: "loyalist", archKey: "desperado", startingXp: 4000 });
  await applyCreationActorState(sheet, ctx2);
  assert.equal(actor.system.experience.total, 5000);

  // 3) Игрок получил +500 XP за сессию (стало 5500), затем сменил расу на Гено-Сплайса (15% -> +600 вместо +1000): 5500 - 1000 + 600 = 5100
  actor.system.experience.total = 5500;
  const ctx3 = prepareCreationContext(sheet, { raceKey: "splice", alignment: "loyalist", archKey: "desperado", startingXp: 4000, spliceAdaptations: { base: {}, extras: [] } });
  const r3 = await applyCreationActorState(sheet, ctx3);
  assert.equal(r3.fastLearnerPct, 15);
  assert.equal(r3.fastLearnerXpBonus, 600);
  assert.equal(actor.system.experience.total, 5100);

  // 4) Астартес без Fast Learner получает ровно 5000 XP
  const { actor: sm, sheet: smSheet } = makeMockCreationActor();
  const smCtx = prepareCreationContext(smSheet, { raceKey: "astartes", alignment: "loyalist", startingXp: 5000 });
  const smRes = await applyCreationActorState(smSheet, smCtx);
  assert.equal(smRes.fastLearnerPct, 0);
  assert.equal(smRes.fastLearnerXpBonus, 0);
  assert.equal(sm.system.experience.total, 5000);
});

test("prepareSkillsAndXp exposes derived system.experience.fastLearnerPct on character actors", () => {
  const system = {
    skills: {},
    groupSkills: {},
    bio: { homeworld: "" },
    advanceTalents: [],
    experience: { total: 5000, spentElite: 0, spentOther: 0 }
  };
  prepareSkillsAndXp({
    actor: { system, items: [] },
    system,
    buckets: {
      trait: [{ name: "Fast Learner (25)", type: "trait", system: { rating: "25" } }],
      talent: [],
      psychicPower: [],
      techPower: [],
      navigatorPower: []
    },
    chars: {},
    diseaseAcrobaticsMod: 0,
    frameState: null
  });
  assert.equal(system.experience.fastLearnerPct, 25);
});

test("GM Console grantAward applies each actor's Fast Learner (%) independently", async () => {
  const prevChat = globalThis.ChatMessage;
  const posted = [];
  globalThis.ChatMessage = { create: async payload => { posted.push(payload); return payload; } };
  try {
    const makePlayer = (name, total, flRating) => ({
      id: `p-${name}`,
      name,
      type: "character",
      items: flRating ? [{ type: "trait", name: `Fast Learner (${flRating})`, system: { rating: String(flRating) } }] : [],
      system: { race: "human", alignment: "loyalist", experience: { total } },
      async update(upd) {
        if ("system.experience.total" in upd) this.system.experience.total = upd["system.experience.total"];
      }
    });
    const human = makePlayer("Реймунд", 5000, 25);
    const astartes = makePlayer("Тит", 5000, 0);
    const lost = makePlayer("Эльдар", 5000, -25);

    assert.equal(fastLearnerPctFromActor(human), 25);
    assert.equal(fastLearnerPctFromActor(astartes), 0);
    assert.equal(fastLearnerPctFromActor(lost), -25);

    await grantAward([human, astartes, lost], { xp: 400, reason: "За сессию" });
    assert.equal(human.system.experience.total, 5500, "Human +25% receives +500 XP");
    assert.equal(astartes.system.experience.total, 5400, "Astartes 0% receives +400 XP");
    assert.equal(lost.system.experience.total, 5300, "Lost Path -25% receives +300 XP");
    assert.equal(posted.length, 1);
    assert.match(posted[0].content, /Fast Learner \+25%/);
    assert.match(posted[0].content, /Fast Learner -25%/);
  } finally {
    globalThis.ChatMessage = prevChat;
  }
});

test("Advance tab and Downtime training wire Fast Learner badge/grant and XP scaling", () => {
  const hbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-advance.hbs"), "utf8");
  assert.match(hbs, /xp-fl-badge/);
  assert.match(hbs, /xp-grant-btn/);
  assert.match(hbs, /system\.experience\.fastLearnerPct/);

  const dt = fs.readFileSync(path.join(ROOT, "module/apps/gm-console/downtime-40k.mjs"), "utf8");
  assert.match(dt, /fastLearnerPctFromActor/);
  assert.match(dt, /applyFastLearnerXp/);
});

// ═══════════════════════════════════════════════════════════════════════════
//  3. ПОРТАТИВНЫЙ ПЕРЕНОС КАРТЫ СЕКТОРА И ПАУТИНЫ МЕЖДУ МИРАМИ
// ═══════════════════════════════════════════════════════════════════════════

function buildSampleSourceWorld() {
  const folders = [
    { id: "fldRoot", name: "Предел Безмолвия", folder: null },
    { id: "fldSub", name: "Северный Предел", folder: "fldRoot" }
  ];
  const actors = [
    {
      id: "sysOldA",
      name: "Звезда Зари",
      type: "starSystem",
      img: "icons/svg/sun.svg",
      folder: "fldSub",
      ownership: { default: 2 },
      system: { region: "Северный Предел", sector: "Предел Безмолвия", journalUuid: "JournalEntry.DEAD1234" },
      flags: { "warhammer-dbc": { starColor: "#e9c46a", journalUuid: "JournalEntry.DEAD1234" } },
      items: [
        { _id: "STAR000000000001", name: "Заря Прайм", type: "celestialBody", system: { bodyType: "star" } },
        { _id: "PLAN000000000002", name: "Порт-Заря", type: "celestialBody", system: { bodyType: "planet", parentId: "STAR000000000001" } },
        { _id: "GATE000000000003", name: "Врата Зари", type: "celestialBody", system: { bodyType: "webwayGate", parentId: "PLAN000000000002" } }
      ]
    },
    {
      id: "sysOldB",
      name: "Кузня Мрака",
      type: "starSystem",
      img: "icons/svg/sun.svg",
      folder: "fldRoot",
      system: { region: "Южный Предел" },
      items: [
        { _id: "STAR000000000011", name: "Мрак-Альфа", type: "celestialBody", system: { bodyType: "star" } }
      ]
    },
    {
      id: "sysPocketOld",
      name: "Карман Теней",
      type: "starSystem",
      img: "icons/svg/sun.svg",
      folder: null,
      system: { region: "Паутина" },
      items: [
        { _id: "short_bad_id", name: "Чёрное Солнце", type: "celestialBody", system: { bodyType: "star" } },
        { _id: "moon_bad_id", name: "Осколок", type: "celestialBody", system: { bodyType: "planet", parentId: "short_bad_id" } }
      ]
    },
    {
      id: "shipOld1",
      name: "Крейсер Аквила",
      type: "ship",
      system: {}
    }
  ];

  const envelope = {
    _v: 3,
    _primaryMeta: { id: "sec_main", name: "Предел Безмолвия", gmOnly: false, presetKey: "" },
    _order: ["sec_main", "sec_second"],
    width: 2400,
    height: 1500,
    sectors: [{ id: "sc1", name: "Предел Безмолвия", poly: [[100, 100], [2300, 100], [2300, 1400], [100, 1400]] }],
    subsectors: [{ id: "sub1", name: "Северный Предел", color: "#9c8a5a", poly: [[200, 200], [900, 200], [900, 900]] }],
    zones: [{ id: "z1", name: "Шторм", kind: "warpstorm", poly: [[300, 300], [600, 300], [500, 600]] }],
    worlds: [{ id: "w_local_1", name: "Маяк-9", x: 1100, y: 700 }],
    pos: { sysOldA: [500, 400], sysOldB: [1500, 900] },
    flags: { sysOldA: { key: true, journal: "JournalEntry.DEAD999" } },
    routes: [{ id: "rt1", a: "sysOldA", b: "sysOldB", kind: "stable", note: "Тракт" }],
    ships: { shipOld1: { sys: "sysOldA", body: "PLAN000000000002", inWarp: true, dayAcc: 4 } },
    plan: { ship: "shipOld1", from: "sysOldA", to: "sysOldB" },
    jump: { active: true },
    eras: [{ id: "m42", code: "M42", label: "Эпоха Разлома", systemStates: { sysOldA: "besieged", w_local_1: "lost" } }],
    activeEra: "m42",
    chronicle: [
      { id: "ch1", date: "014.M42", title: "Осада Зари", targetId: "sysOldA" },
      { id: "ch2", date: "015.M42", title: "Гибель Маяка", targetId: "w_local_1" }
    ],
    webway: {
      v: 1,
      enabled: true,
      width: 2400,
      height: 2400,
      nodes: [
        { id: "wn_vault", kind: "nexus", x: 1200, y: 1200, name: VAULT_OF_THOUSAND_PATHS_NAME, stability: "stable" },
        {
          id: "wn_gate", kind: "webwayGate", x: 700, y: 800, name: "Врата Зари",
          linkedSystemId: "sysOldA", linkedBodyId: "GATE000000000003", linkedWorldId: "w_local_1"
        },
        {
          id: "wn_pocket", kind: "pocket", x: 1700, y: 900, name: "Тайник Теней",
          pocketSystemId: "sysPocketOld"
        },
        { id: "wn_rift", kind: "warpRift", x: 1800, y: 1500, name: "Разлом", stability: "breached" }
      ],
      edges: [
        { id: "we_nex", a: "wn_vault", b: "wn_gate", isNexusLink: true, widthClass: "giant", stability: "stable" },
        { id: "we_cor", a: "wn_gate", b: "wn_pocket", isNexusLink: false, widthClass: "medium", stability: "stable" },
        // Нелегальная нексус-связь с варп-разломом должна быть отброшена при нормализации
        { id: "we_illegal", a: "wn_vault", b: "wn_rift", isNexusLink: true, widthClass: "narrow", stability: "breached" }
      ],
      zones: [{ id: "wz1", kind: "warpTear", name: "Разрыв", x: 1800, y: 1500, rx: 160, ry: 120 }],
      dioramas: {
        commorragh: { id: "commorragh", title: "Комморраг", landmarks: [{ id: "lm1", name: "Шпиль", stratum: "high", x: 10, y: 20, z: 30 }] },
        wn_pocket: { id: "wn_pocket", title: "Диорама Тайника", landmarks: [{ id: "lm2", name: "Алтарь", stratum: "mid", x: 0, y: 0, z: 0 }] }
      }
    },
    _extra: {
      sec_second: {
        _meta: { name: "Запасной Сектор", gmOnly: true, presetKey: "" },
        width: 2000,
        height: 1200,
        sectors: [{ id: "sc2", name: "Запасной Сектор", poly: [[0, 0], [1000, 0], [1000, 1000]] }],
        subsectors: [],
        zones: [],
        worlds: [],
        pos: { sysOldB: [800, 500] },
        flags: {},
        routes: [],
        ships: {},
        webway: null
      }
    }
  };

  return { envelope, actors, folders };
}

test("Sector + Webway transfer round-trip serializes actors, strips dead journals/jumps, and remaps every ID cleanly", () => {
  const { envelope, actors, folders } = buildSampleSourceWorld();

  const bundle = buildSectorTransferBundle({
    envelope,
    activeId: "sec_main",
    actors,
    folders,
    scope: "active",
    includeWebway: true,
    includeSystems: true,
    includeShips: true,
    regions: ["Северный Предел", "Неиспользуемый"],
    systemVersion: "0.8.25",
    worldTitle: "Кампания-Источник"
  });

  assert.equal(bundle.format, SECTOR_TRANSFER_FORMAT);
  assert.equal(bundle.version, SECTOR_TRANSFER_VERSION);
  assert.equal(bundle.scope, "active");
  assert.equal(bundle.sectors.length, 1);
  assert.equal(bundle.systems.length, 3, "Bundles both map starSystems AND Webway pocket starSystem");
  assert.equal(bundle.sectors[0].atlas.plan, null, "Active warp plan scrubbed");
  assert.equal(bundle.sectors[0].atlas.jump, null, "Active jump animation scrubbed");

  const sysASnap = bundle.systems.find(s => s.sourceId === "sysOldA");
  assert.deepEqual(sysASnap.folderPath, ["Предел Безмолвия", "Северный Предел"]);
  assert.equal(sysASnap.system.journalUuid, "", "Dead cross-world journalUuid stripped");
  assert.equal(sysASnap.flags["warhammer-dbc"].starColor, "#e9c46a", "Visual starColor preserved");
  assert.equal("journalUuid" in sysASnap.flags["warhammer-dbc"], false);
  assert.equal(sysASnap.items.length, 3);

  // Проверка парсинга после JSON round-trip
  const parsed = parseSectorTransferPayload(JSON.stringify(bundle));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.sectorCount, 1);
  assert.equal(parsed.summary.systemCount, 3);
  assert.equal(parsed.summary.bodyCount, 6);
  assert.equal(parsed.summary.webwayNodeCount, 4);
  assert.equal(parsed.summary.webwayEdgeCount, 2, "Illegal nexus link to warpRift dropped");
  assert.equal(parsed.summary.dioramaCount, 2);

  // Ремап ID актёров и тел под новый мир
  const systemIdMap = new Map([
    ["sysOldA", "sysNewA"],
    ["sysOldB", "sysNewB"],
    ["sysPocketOld", "sysPocketNew"]
  ]);
  const bodyIdMap = new Map([
    ["sysOldA:PLAN000000000002", "PLANNEW000000002"],
    ["sysOldA:GATE000000000003", "GATENEW000000003"]
  ]);
  const shipIdMap = new Map([["shipOld1", "shipNew1"]]);

  const targetEnv = {
    _v: 3,
    _primaryMeta: { id: "sec_main", name: "Существующий Сектор Мира 2", gmOnly: false, presetKey: "" },
    _order: ["sec_main"],
    width: 2000,
    height: 1200,
    sectors: [{ id: "orig_sc", name: "Существующий Сектор Мира 2", poly: [[0, 0], [500, 0], [500, 500]] }],
    pos: { existingSys: [400, 400] },
    _extra: {}
  };

  // Режим `"add"` не трогает существующий сектор и создаёт новый слот без коллизии ID
  const planned = planSectorImport(targetEnv, parsed.bundle, {
    mode: "add",
    includeWebway: true,
    systemIdMap,
    bodyIdMap,
    shipIdMap
  });

  assert.equal(orderedIds(planned.envelope).length, 2, "Original sector preserved + new sector added");
  assert.notEqual(planned.activeId, "sec_main", "Collision with existing sec_main avoided");
  assert.ok(readAtlasFromEnvelope(planned.envelope, "sec_main").pos.existingSys, "Existing sector intact");

  const imported = readAtlasFromEnvelope(planned.envelope, planned.activeId);
  assert.deepEqual(imported.pos.sysNewA, [500, 400]);
  assert.deepEqual(imported.pos.sysNewB, [1500, 900]);
  assert.equal(imported.pos.sysOldA, undefined);
  assert.equal(imported.flags.sysNewA.key, true);
  assert.equal("journal" in imported.flags.sysNewA, false, "Dead journal UUID cleaned from flags");
  assert.equal(imported.routes.length, 1);
  assert.equal(imported.routes[0].a, "sysNewA");
  assert.equal(imported.routes[0].b, "sysNewB");
  assert.equal(imported.ships.shipNew1.sys, "sysNewA");
  assert.equal(imported.ships.shipNew1.body, "PLANNEW000000002");
  assert.equal(imported.ships.shipNew1.inWarp, false);
  assert.equal(imported.eras[0].systemStates.sysNewA, "besieged");
  assert.equal(imported.eras[0].systemStates.w_local_1, "lost", "Local world ID kept");
  assert.equal(imported.chronicle[0].targetId, "sysNewA");
  assert.equal(imported.chronicle[1].targetId, "w_local_1");

  // Паутина и 3D-диорамы перепривязаны полностью
  const gateNode = imported.webway.nodes.find(n => n.id === "wn_gate");
  const pocketNode = imported.webway.nodes.find(n => n.id === "wn_pocket");
  assert.equal(gateNode.linkedSystemId, "sysNewA");
  assert.equal(gateNode.linkedBodyId, "GATENEW000000003");
  assert.equal(gateNode.linkedWorldId, "w_local_1");
  assert.equal(pocketNode.pocketSystemId, "sysPocketNew");
  assert.ok(imported.webway.dioramas.commorragh);
  assert.ok(imported.webway.dioramas.wn_pocket);
});

test("prepareSystemActorCreateData repairs invalid non-16-char embedded _ids and keeps parentId links intact", () => {
  const { actors } = buildSampleSourceWorld();
  const snap = serializeStarSystemActor(actors[2]); // sysPocketOld с невалидными _id: short_bad_id / moon_bad_id
  const prep = prepareSystemActorCreateData(snap, { folderId: "fldTarget" });

  assert.equal(prep.actorData.folder, "fldTarget");
  assert.equal(prep.actorData.items.length, 2);
  const [star, planet] = prep.actorData.items;
  assert.match(star._id, /^[A-Za-z0-9]{16}$/);
  assert.match(planet._id, /^[A-Za-z0-9]{16}$/);
  assert.notEqual(star._id, planet._id);
  assert.equal(planet.system.parentId, star._id, "Planet parentId remapped to repaired 16-char star _id");
});

test("Webway-only export and merge import enforce Vault of a Thousand Paths singleton and Nexus invariants", () => {
  const { envelope, actors, folders } = buildSampleSourceWorld();
  const wwBundle = buildSectorTransferBundle({
    envelope,
    activeId: "sec_main",
    actors,
    folders,
    scope: "webway",
    includeSystems: true
  });

  assert.equal(wwBundle.scope, "webway");
  assert.equal(wwBundle.sectors.length, 0);
  assert.ok(wwBundle.webway);
  // В webway-экспорт попадают только системы, на которые ссылается сама Паутина (sysOldA и sysPocketOld, но не sysOldB)
  const bundledIds = new Set(wwBundle.systems.map(s => s.sourceId));
  assert.equal(bundledIds.has("sysOldA"), true);
  assert.equal(bundledIds.has("sysPocketOld"), true);
  assert.equal(bundledIds.has("sysOldB"), false);

  const existingWw = {
    v: 1,
    enabled: true,
    width: 2200,
    height: 2200,
    nodes: [
      { id: "wn_existing_vault", kind: "nexus", x: 1100, y: 1100, name: VAULT_OF_THOUSAND_PATHS_NAME },
      { id: "wn_existing_hub", kind: "hub", x: 900, y: 900, name: "Старый Хаб" }
    ],
    edges: [{ id: "we_old", a: "wn_existing_vault", b: "wn_existing_hub", isNexusLink: false }],
    zones: [],
    dioramas: {}
  };

  const merged = planWebwayImport(existingWw, wwBundle.webway, {
    mode: "merge",
    systemIdMap: new Map([["sysOldA", "sysTargetA"]]),
    bodyIdMap: new Map([["sysOldA:GATE000000000003", "gateTargetBody"]])
  });

  const vaults = merged.nodes.filter(n => isVaultOfThousandPaths(n));
  assert.equal(vaults.length, 1, "Vault of a Thousand Paths remains strictly singleton after merge");
  assert.equal(vaults[0].id, "wn_existing_vault", "Existing Vault kept and incoming edges reconnected to it");

  const reconnectedNexus = merged.edges.find(e => e.isNexusLink);
  assert.ok(reconnectedNexus, "Incoming Nexus-to-Gate link survived merge");
  assert.ok(reconnectedNexus.a === "wn_existing_vault" || reconnectedNexus.b === "wn_existing_vault");

  const importedGate = merged.nodes.find(n => n.name === "Врата Зари");
  assert.equal(importedGate.linkedSystemId, "sysTargetA");
  assert.equal(importedGate.linkedBodyId, "gateTargetBody");
  assert.ok(merged.dioramas.commorragh, "Commorragh diorama preserved in merge");
});

test("Multi-sector scope='all' with replace-all and fallback raw JSON parsing work and reject invalid input", () => {
  const { envelope, actors, folders } = buildSampleSourceWorld();
  const allBundle = buildSectorTransferBundle({ envelope, actors, folders, scope: "all", includeWebway: true, includeSystems: true });
  assert.equal(allBundle.sectors.length, 2);

  const replaced = planSectorImport({}, allBundle, {
    mode: "replace-all",
    systemIdMap: new Map([["sysOldA", "nA"], ["sysOldB", "nB"], ["sysPocketOld", "nP"]])
  });
  assert.deepEqual(orderedIds(replaced.envelope), ["sec_main", "sec_second"]);
  assert.equal(replaced.envelope._primaryMeta.name, "Предел Безмолвия");
  assert.equal(readAtlasFromEnvelope(replaced.envelope, "sec_second").pos.nB[0], 800);

  // Сырой JSON Паутины
  const rawWwParsed = parseSectorTransferPayload({
    nodes: [{ id: "n1", kind: "hub", name: "Хаб", x: 500, y: 500 }],
    edges: []
  });
  assert.equal(rawWwParsed.ok, true);
  assert.equal(rawWwParsed.bundle.scope, "webway");
  assert.equal(rawWwParsed.summary.webwayNodeCount, 1);

  // Невалидный JSON
  assert.equal(parseSectorTransferPayload("{broken").ok, false);
  assert.equal(parseSectorTransferPayload({ foo: "bar" }).ok, false);
  assert.equal(parseSectorTransferPayload({ format: SECTOR_TRANSFER_FORMAT, version: 999 }).ok, false);
});

test("Sector inspector and Webway UI wire export/import actions cleanly", () => {
  const insp = fs.readFileSync(path.join(ROOT, "module/apps/sector/inspector.mjs"), "utf8");
  assert.match(insp, /data-act="atlas-export"/);
  assert.match(insp, /data-act="atlas-import"/);

  const wire = fs.readFileSync(path.join(ROOT, "module/apps/sector/editor-panel-wire.mjs"), "utf8");
  assert.match(wire, /case "atlas-export":/);
  assert.match(wire, /case "atlas-import":/);

  const wwInsp = renderWebwayTopbar({
    W: { enabled: true }, view: { nodes: [], edges: [] }, isGM: true, uiState: { editMode: true }
  });
  assert.match(wwInsp, /data-wwact="export-json"/);
  assert.match(wwInsp, /data-wwact="import-json"/);

  const wwCtrl = fs.readFileSync(path.join(ROOT, "module/apps/sector/webway/webway-controller.mjs"), "utf8");
  assert.match(wwCtrl, /"export-json",\s*"import-json"/);
  assert.match(wwCtrl, /case "export-json":/);
  assert.match(wwCtrl, /case "import-json":/);
});
