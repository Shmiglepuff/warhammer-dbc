// tests/full-system-audit-regressions.test.mjs
// Регрессионные тесты по итогам сквозного аудита создания персонажа, боёвки, листов, world-sync, связей, мастерской и сектора.

import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= {
  utils: {
    mergeObject: (a, b) => ({ ...a, ...b }),
    deepClone: (x) => structuredClone(x),
    getProperty: (o, p) => p.split(".").reduce((acc, k) => acc?.[k], o),
    setProperty: (o, p, v) => {
      const ks = p.split(".");
      let c = o;
      for (let i = 0; i < ks.length - 1; i++) c = (c[ks[i]] ??= {});
      c[ks.at(-1)] = v;
    },
    flattenObject: (o) => o,
    randomID: () => "abcd1234"
  }
};
globalThis.Hooks ??= { on() {}, once() {}, off() {}, callAll() {} };
globalThis.ui ??= { notifications: { info() {}, warn() {}, error() {} } };
globalThis.CONFIG ??= { Dice: { randomUniform: () => 0.5 } };
globalThis.game ??= {
  user: { id: "gm1", isGM: true, name: "GM" },
  settings: { get: () => false, set: async () => {}, register() {}, settings: new Map() },
  packs: new Map(),
  actors: new Map(),
  users: []
};

import { RACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { SKILL_RANKS } from "../module/constants/characteristics.mjs";
import { SKILL_RANK_BONUS } from "../module/automation/core/rules-math.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { prepareCreationContext, applyCreationActorState } from "../module/sheets/character/creation/apply-actor-state.mjs";
import { GearGrantCreationMixin } from "../module/sheets/character/creation/gear-grant.mjs";
import { creationGearDocAllowed, effectiveGearRarity } from "../module/sheets/character/creation/gear-rules.mjs";
import { SkillsGrantCreationMixin } from "../module/sheets/character/creation/skills-grant.mjs";
import { buildStartingTalentPlan, splitTopLevel } from "../module/sheets/character/grant-lists.mjs";
import { CharGenPowersMixin } from "../module/apps/chargen/step-powers.mjs";
import { unnaturalRating } from "../module/helpers/test.mjs";
import { applyCharChanges } from "../module/automation/core/derived/ae/appliers-stats.mjs";
import { applyCombatChanges } from "../module/automation/core/derived/ae/appliers-combat.mjs";
import { readDriverOperateTotal } from "../module/data/derived/vehicle/crew-operate.mjs";
import { sanitizeSquadPayload } from "../module/combat/command/schema.mjs";
import { extractActiveConditions } from "../module/automation/apps/minions/conditions-ui.mjs";
import { validateNightOp } from "../module/helpers/socket-auth/validate-night.mjs";
import { diffItemPatch } from "../module/seed/world-sync/match-diff.mjs";
import { planCourse } from "../module/apps/sector-fleet.mjs";
import { applyRelationsOpAsGM } from "../module/apps/relations/store.mjs";
import { loadCraftProjects } from "../module/apps/craft/store.mjs";

function makeActor(overrides = {}) {
  const items = overrides.items || [];
  items.contents = items;
  items.get = (id) => items.find(i => i.id === id);
  const flags = overrides.flags || {};
  const actor = {
    id: overrides.id || "act1",
    uuid: overrides.uuid || "Actor.act1",
    name: overrides.name || "Test",
    type: overrides.type || "character",
    system: structuredClone(overrides.system || {}),
    items,
    effects: overrides.effects || [],
    flags,
    getFlag(scope, key) { return flags?.[scope]?.[key]; },
    async setFlag(scope, key, val) { (flags[scope] ??= {})[key] = val; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        if (k.startsWith("flags.")) {
          const [, scope, ...rest] = k.split(".");
          let cur = (flags[scope] ??= {});
          for (let i = 0; i < rest.length - 1; i++) cur = (cur[rest[i]] ??= {});
          cur[rest.at(-1)] = v;
        } else if (k.startsWith("system.")) {
          const parts = k.slice(7).split(".");
          let cur = actor.system;
          for (let i = 0; i < parts.length - 1; i++) cur = (cur[parts[i]] ??= {});
          cur[parts.at(-1)] = v;
        }
      }
    }
  };
  return actor;
}

test("1. Chargen: archCharPicks для Нумена, цена Кустодес (3000 XP), patronGod для Наги/Слаангора и removesTraits Digitigrade", async () => {
  const numen = makeActor({
    system: { characteristics: { ws: {}, bs: {}, s: {}, t: {}, ag: {}, int: {}, per: {}, wp: {}, fel: {}, inf: {} }, wounds: {}, fate: {}, experience: { total: 0, spentOther: 0 } }
  });
  const sheet = {
    actor: numen,
    _resolveCreation: ({ raceKey, subraceKey, archKey }) => ({
      race: RACES[raceKey], sub: SUBRACE_DATA[subraceKey] || null, arch: ARCHETYPES[archKey] || null, past: null, pastKey: ""
    }),
    _creationCharSum: () => ({ ws: 25, bs: 25, s: 25, t: 25, ag: 25, int: 25, per: 25, wp: 25, fel: 25, inf: 19 }),
    _rollWoundsFormula: async () => 10
  };
  const ctxN = prepareCreationContext(sheet, {
    raceKey: "human", archKey: "numen", alignment: "renegade",
    archCharPicks: { arch_c0: ["ws"], arch_c1: ["int"] }
  });
  assert.deepEqual(ctxN.aelBundle?.resolvedArchMods, { ws: 5, int: 2 }, "numen archCharPicks обязаны резолвиться вне ветки Аэльдари");
  await applyCreationActorState(sheet, ctxN);
  assert.equal(numen.system.characteristics.ws.base, 30);
  assert.equal(numen.system.characteristics.int.base, 27);

  const cust = makeActor({
    system: { characteristics: { ws: {}, bs: {}, s: {}, t: {}, ag: {}, int: {}, per: {}, wp: {}, fel: {}, inf: {} }, wounds: {}, fate: {}, experience: { total: 9000, spentOther: 0 } }
  });
  const sheetC = { ...sheet, actor: cust };
  const ctxC = prepareCreationContext(sheetC, { raceKey: "custodes", alignment: "loyalist", startingXp: 9000 });
  await applyCreationActorState(sheetC, ctxC);
  assert.equal(cust.system.experience.spentOther, 3000, "Кустодес обязан списывать 3000 XP в spentOther");

  const sla = makeActor({
    system: { characteristics: { ws: {}, bs: {}, s: {}, t: {}, ag: {}, int: {}, per: {}, wp: {}, fel: {}, inf: {} }, wounds: {}, fate: {}, experience: { total: 1000, spentOther: 0 } }
  });
  const sheetS = { ...sheet, actor: sla };
  const ctxS = prepareCreationContext(sheetS, { raceKey: "beastman", subraceKey: "slaangor", alignment: "heretic" });
  await applyCreationActorState(sheetS, ctxS);
  assert.equal(sla.system.patronGod, "slaanesh", "Слаангор обязан выставлять system.patronGod = slaanesh");
  assert.ok(SUBRACE_DATA.slaangor.removesTraits?.includes("Digitigrade"), "Слаангор обязан снимать расовый Digitigrade (1)");
});

test("2. Chargen Gear, Skills, Talents & Powers: составные выборы, tierQualities, Half-Eldar имперка, Ratling Trade, World Eaters Hatred×3, Grey Knight Доминус и Санктик", async () => {
  const gearSheet = Object.assign(Object.create(GearGrantCreationMixin.prototype), { _splitTopLevel: splitTopLevel });

  const azPlan = gearSheet._buildCreationGearPlan({ race: RACES.azuriane, arch: null, picks: [] });
  assert.ok(azPlan.resolved.every(r => !r.endsWith(")") || r.includes("(")), "Скобки (2 Good.Q и 1 Best.Q) у Азуриан не должны разрываться");

  const exPlan = gearSheet._buildCreationGearPlan({ race: RACES.exodite, arch: ARCHETYPES.exExile, picks: [] });
  const meleeReq = exPlan.requests.find(r => r.kind === "melee");
  assert.ok(meleeReq && meleeReq.tierQualities?.length === 3, "exExile «2 ближних оружия (R0 Best.Q / R1 Good.Q / R2)» должен давать melee + 3 ступени качества");
  const armorReq = exPlan.requests.find(r => r.kind === "armor");
  assert.ok(armorReq && armorReq.tierQualities?.length === 3, "exExile «Любая броня (R0 Best.Q / R1 Good.Q / R2)» должен давать armor + 3 ступени качества");

  const psyModPlan = gearSheet._buildCreationGearPlan({ race: RACES.human, arch: ARCHETYPES.loyal10, picks: [] });
  const modChoice = psyModPlan.choiceDefs.find(opts => opts.some(o => /модификац/i.test(o)));
  assert.ok(modChoice?.every(o => /до R1/i.test(o) && /модификац/i.test(o)), "loyal10 «2 модификации для оружия или брони (до R1)» сохраняет тип и редкость в обеих ветвях");

  const scoutPlan = gearSheet._buildCreationGearPlan({ race: RACES.astartes, arch: ARCHETYPES.loyal18, archKey: "loyal18", picks: [] });
  assert.ok(!scoutPlan.resolved.some(r => /Power Armour Mk III/i.test(r)), "Разведчик (loyal18) со Scout Carapace не должен получать расовую Power Armour");

  const impDoc = { name: "Лазпистолет", type: "weapon", system: { availability: 0, weaponClass: "pistol" } };
  assert.equal(creationGearDocAllowed(impDoc, { kind: "ranged", rarity: 2 }, { raceKey: "halfEldar", race: RACES.halfEldar, align: "loyalist" }, ["Имперское"]), true, "Лоялист Полуэльдар должен иметь доступ к имперскому снаряжению");
  const impBio = { name: "Бионическая рука", type: "implant", system: { availability: 1, category: "bionic" } };
  assert.equal(effectiveGearRarity(impBio, { raceKey: "halfEldar", race: RACES.halfEldar, align: "loyalist" }, ["Имперское"]).shift, 0, "Полуэльдар не получает +1 штраф к имперской бионике");

  const skSheet = Object.assign(Object.create(SkillsGrantCreationMixin.prototype), { _ruSkills: s => s });
  const ratPlan = skSheet._buildCreationSkillPlan({ race: RACES.ratling });
  assert.ok(ratPlan.fixed.some(s => /Trade\s*\(\s*Cook\s*\)/i.test(s)), "Ратлинг обязан сохранять фиксированный Trade (Cook)");

  const wePlan = await buildStartingTalentPlan(["Hatred (любые три)"]);
  assert.equal(wePlan.choices[0]?.count, 3, "Пожиратели Миров «Hatred (любые три)» обязаны давать 3 слота");

  const twwPlan = await buildStartingTalentPlan(["Ambidextrous или Two Weapon Wielder (любой 1)"]);
  assert.deepEqual(twwPlan.choices[0]?.options, ["Ambidextrous", "Two Weapon Wielder (Melee)", "Two Weapon Wielder (Ranged)"]);

  const peerOrPlan = await buildStartingTalentPlan(["Air of Authority или Peer (любые 2)"]);
  assert.equal(peerOrPlan.choices[0]?.wildOptions?.["Peer (любые 2)"]?.count, 2);

  const gkApp = Object.assign(Object.create(CharGenPowersMixin.prototype), {
    S: { raceKey: "astartes", align: "loyalist", archKey: "loyal24" },
    _trainingPlan: { talentPlan: { special: ["500 xp на Психосилы (Доминус и Санктик, глава V)"], fixed: [], choices: [] }, talentNotes: [] }
  });
  const lim = gkApp._psyDisciplineLimit();
  assert.ok(lim?.subtypes?.has("доминус и санктик"), "Серый Рыцарь обязан фильтровать психосилы по подтипу «Доминус и Санктик»");
});

test("3. Derived, Combat & Sheets: master +40, navigatorPower XP, inheritor/sslyth Fate, Harpy Flyer A.b×2, AE unnatural & cognition.regen & PR, Operate specialty, Command baseCohesion 0, Radiation, NightOp UUID", async () => {
  assert.equal(SKILL_RANKS.master?.bonus, 40);
  assert.equal(SKILL_RANK_BONUS.master, 40);

  // Наследник (+1 Инф.) + Навигатор XP + Гарпия Flyer (A.b×2)
  const a1 = makeActor({
    system: {
      race: "harpy", subrace: "inheritor", alignment: "renegade",
      characteristics: { ws: { base: 30 }, bs: { base: 30 }, s: { base: 30 }, t: { base: 30 }, ag: { base: 50 }, int: { base: 30 }, per: { base: 30 }, wp: { base: 30 }, fel: { base: 30 }, inf: { base: 30 } },
      fate: { base: 0, value: 0, max: 0 }, experience: { total: 1000, spent: 0, current: 1000 }
    },
    items: [
      { id: "tr1", type: "trait", name: "Flyer (A.b×2) / Летун (A.b×2)", system: { rating: 2, hasRating: true, effects: {} } },
      { id: "nv1", type: "navigatorPower", name: "Взгляд Навигатора", system: { xpCost: 300 } }
    ]
  });
  prepareCharacterData(a1);
  assert.equal(a1.system.fate.max, 4, "Субраса inheritor обязана давать +1 к макс. Очкам Бесчестия (Inf.b 3 + 1)");
  assert.equal(a1.system.movement.flyer?.spd, 10, "Гарпия Flyer (A.b×2) при Ag 50 (A.b=5) обязана летать со SPD 10, а не 2");
  assert.equal(a1.system.experience.spentPsy, 300, "Силы Навигатора (system.xpCost) обязаны учитываться в spentPsy");

  // Sslyth сохраняет fateRoll (1–2), не перезаписываясь Inf.b (4)
  const ss = makeActor({
    system: {
      race: "sslyth", alignment: "renegade",
      characteristics: { inf: { base: 40 } },
      fate: { base: 2, value: 2, max: 2 }
    }
  });
  prepareCharacterData(ss);
  assert.equal(ss.system.fate.max, 2, "Сслит обязан сохранять fate.base (2), а не перезаписываться Inf.b (4)");

  // AE wda.unnatural.s попадает в unnaturalRating() + cognition.regen сохраняет бонус Фрейма при сдвиге Int
  const aeActor = makeActor({
    system: {
      characteristics: { s: { total: 40, bonus: 4 }, int: { total: 40, bonus: 4 } },
      cognition: { value: 4, max: 4, regen: 3 }, // base 2 + Lexmechanic +1
      psyker: { rating: 2, sustain: 3, currentRating: -1, ancientMastery: true, negativeSustain: true }
    }
  });
  const buckets = {
    charTotalChanges: new Map([["int", [{ mode: 2, value: 20 }]]]),
    charUnnaturalChanges: new Map([["s", [{ mode: 2, value: 4 }]]]),
    charBonusChanges: new Map(),
    prChanges: [{ mode: 2, value: 1 }],
    initChanges: [], speedChanges: [], ablativeChanges: [], flyerChanges: [],
    woundsMaxChanges: [], fearChanges: [], sizeChanges: [], reactionChanges: [], forceFieldChanges: []
  };
  const modes = { ADD: 2, MULTIPLY: 1, OVERRIDE: 5, UPGRADE: 4, DOWNGRADE: 3 };
  applyCharChanges(aeActor, aeActor.system, buckets, modes, {});
  assert.equal(unnaturalRating(aeActor, "s"), 4, "unnaturalRating() обязан учитывать ActiveEffect wda.unnatural.*");
  assert.equal(aeActor.system.cognition.regen, 4, "Сдвиг Int +20 (ceil 2→3) должен сохранить +1 от Фрейма Лексмеханика (3→4)");

  applyCombatChanges(aeActor, aeActor.system, buckets, modes, {});
  assert.equal(aeActor.system.psyker.currentRating, 0, "PR 2+1=3 при sustain 3 должен дать currentRating=0, а не ломать Ancient Mastery");
  assert.equal(aeActor.system.psyker.negativeSustain, false);

  // Crew Operate specialty matching
  const driver = makeActor({
    system: {
      groupSkills: {
        operate: [
          { specialty: "Пустотные корабли (Voidship)", total: 75 },
          { specialty: "Наземный (Surface)", total: 42 }
        ]
      }
    }
  });
  assert.equal(readDriverOperateTotal(driver, "tracked"), 42, "Водитель танка обязан брать Operate (Surface) 42, а не Voidship 75");

  // Command baseCohesion = 0
  const sq = sanitizeSquadPayload({ name: "Test", baseCohesion: 0 });
  assert.equal(sq.baseCohesion, 0, "baseCohesion = 0 не должно сбрасываться обратно в 10");

  // Minion Radiation badge
  const minActor = makeActor({ system: { conditions: { radiation: true, radiationLevel: 2 } } });
  assert.ok(extractActiveConditions(minActor).some(c => c.key === "radiation" && c.label.includes("Радиация")));

  // NightOp 68-char unlinked token UUID (GM и игрок-владелец непривязанного токена)
  const unlinkedUuid = "Scene.1234567890abcdef.Token.1234567890abcdef.Actor.1234567890abcdef";
  assert.equal(unlinkedUuid.length, 68);
  const plUser = { id: "pl1", isGM: false };
  const gmUser = { id: "gm1", isGM: true };
  const usersMap = new Map([["pl1", plUser], ["gm1", gmUser]]);
  const ownedTokActor = makeActor({ id: "tokAct", uuid: unlinkedUuid });
  ownedTokActor.ownership = { pl1: 3 };
  ownedTokActor.testUserPermission = (u) => u?.id === "pl1";
  const prevFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = (u) => (u === unlinkedUuid ? ownedTokActor : null);
  try {
    const vGm = validateNightOp({ userId: "gm1", op: { keepSorcererId: unlinkedUuid, light: "bright" } }, { users: usersMap, scene: { id: "sc1", active: true } });
    assert.equal(vGm.ok, true, "validateNightOp (ГМ) обязан принимать 68-символьный UUID непривязанного токена");
    const vPl = validateNightOp(
      { userId: "pl1", op: { keepSorcererId: unlinkedUuid, light: "bright" } },
      { users: usersMap, scene: { id: "sc1", active: true }, actors: [ownedTokActor], isNightUserFn: () => true }
    );
    assert.equal(vPl.ok, true, "validateNightOp (игрок) обязан принимать 68-символьный UUID своего непривязанного токена");
  } finally {
    globalThis.fromUuidSync = prevFromUuidSync;
  }
});

test("4. World-Sync, Relations, Craft & Sector: сохранение weapon.arc, cargo notes, drug isAddicted; защита gmHidden; deep-clone Craft; скрытие gmOnly зон", async () => {
  // World-sync: ship component weapon.arc preserved
  const shipComp = { id: "c1", type: "component", name: "Макропушка", system: { power: 4, weapon: { wType: "macrobattery", strength: 3, damage: "1d10+2", crit: 5, range: 6, arc: "prow" } } };
  const canonComp = { name: "Макропушка", system: { power: 5, weapon: { wType: "macrobattery", strength: 4, damage: "1d10+2", crit: 5, range: 6, arc: "" } } };
  const compDiff = diffItemPatch(shipComp, canonComp, { renameName: false });
  assert.equal(compDiff.upd["system.weapon.strength"], 4);
  assert.equal(compDiff.upd["system.weapon"], undefined, "world-sync не имеет права затирать объект system.weapon целиком");
  assert.equal(compDiff.upd["system.weapon.arc"], undefined, "world-sync обязан сохранять установленный сектор обстрела weapon.arc");

  // World-sync: cargo contract notes & drug addiction.isAddicted preserved
  const cargo = { id: "g1", type: "cargo", name: "Прометий", system: { lc: 1, notes: "Контракт Губернатора", price: 500, consignee: "Дом Ворн" } };
  const canonCargo = { name: "Прометий", system: { lc: 2, notes: "", price: 0, consignee: "" } };
  const cargoDiff = diffItemPatch(cargo, canonCargo, { renameName: false });
  assert.equal(cargoDiff.upd["system.lc"], 2);
  assert.equal(cargoDiff.upd["system.notes"], undefined);
  assert.equal(cargoDiff.upd["system.price"], undefined);
  assert.equal(cargoDiff.upd["system.consignee"], undefined);

  const drug = { id: "d1", type: "drug", name: "Френзон", system: { addiction: { hasAddiction: true, minDose: 1, isAddicted: true } } };
  const canonDrug = { name: "Френзон", system: { addiction: { hasAddiction: true, minDose: 2, isAddicted: false } } };
  const drugDiff = diffItemPatch(drug, canonDrug, { renameName: false });
  assert.equal(drugDiff.upd["system.addiction.minDose"], 2);
  assert.equal(drugDiff.upd["system.addiction.isAddicted"], undefined, "world-sync обязан сохранять addiction.isAddicted");

  // Relations: non-GM upsertLink never overwrites GM's gmHidden link
  let savedReg = {
    version: 1,
    links: [{ id: "secret1", fromId: "pc1", toId: "npc1", kind: "secret", trust: -2, mutual: true, note: "", gmNote: "Агент Альфа-Легиона", gmHidden: true }],
    knownNpcs: { npc1: { actorId: "npc1", scope: "all", allowedActorIds: [] } },
    layout: {}
  };
  const pc1 = makeActor({ id: "pc1", type: "character" });
  pc1.hasPlayerOwner = true;
  pc1.ownership = { pl1: 3 };
  pc1.testUserPermission = (u, lvl) => u?.id === "pl1";
  const npc1 = makeActor({ id: "npc1", type: "character" });
  npc1.hasPlayerOwner = false;
  const prevSettings = globalThis.game.settings;
  const prevActors = globalThis.game.actors;
  globalThis.game.actors = new Map([["pc1", pc1], ["npc1", npc1]]);
  globalThis.game.settings = {
    get: (_ns, k) => (k === "relationsRegistry" ? structuredClone(savedReg) : []),
    set: async (_ns, k, v) => { if (k === "relationsRegistry") savedReg = structuredClone(v); }
  };
  try {
    const ok = await applyRelationsOpAsGM(
      { op: "upsertLink", link: { fromId: "pc1", toId: "npc1", kind: "ally", trust: 1, mutual: true } },
      { id: "pl1", isGM: false }
    );
    assert.equal(ok, true);
    const secret = savedReg.links.find(l => l.id === "secret1");
    assert.equal(secret?.gmHidden, true, "Игрок не может снять gmHidden со скрытой связи ГМа");
    assert.equal(secret?.gmNote, "Агент Альфа-Легиона", "Игрок не может затереть секретную gmNote ГМа");
  } finally {
    globalThis.game.settings = prevSettings;
    globalThis.game.actors = prevActors;
  }

  // Craft store: loadCraftProjects deep-clones nested project
  const storedProjects = [{ id: "p1", title: "Клинок", mode: "craft", project: { accumulated: 5, shifts: 1, fatigue: 1, log: [{ n: 1 }] }, bioLog: [] }];
  globalThis.game.settings = { get: () => storedProjects };
  try {
    const loaded1 = loadCraftProjects();
    loaded1[0].project.accumulated = 999;
    const loaded2 = loadCraftProjects();
    assert.equal(loaded2[0].project.accumulated, 5, "loadCraftProjects должен возвращать deep-clone без мутации кэша");
  } finally {
    globalThis.game.settings = prevSettings;
  }

  // Sector planCourse respects explicit isGM: false even when game.user.isGM is true
  const nodes = {
    s1: { id: "s1", name: "Альфа", pos: [0, 0] },
    s2: { id: "s2", name: "Бета", pos: [100, 0] }
  };
  const A = {
    routes: [{ id: "r1", a: "s1", b: "s2", kind: "stable" }],
    zones: [{ id: "z1", kind: "warpstorm", name: "Секретный Шторм", gmOnly: true, poly: [[40, -50], [60, -50], [60, 50], [40, 50]] }]
  };
  const inBox = (pt) => pt[0] >= 40 && pt[0] <= 60 && pt[1] >= -50 && pt[1] <= 50;
  const playerPlan = planCourse({ A, nodes, inPoly: inBox }, "s1", "s2", { direct: false, isGM: false });
  assert.equal(playerPlan.legs[0].hazards.length, 0, "planCourse(isGM: false) не должен раскрывать игрокам gmOnly зоны");
  const gmPlan = planCourse({ A, nodes, inPoly: inBox }, "s1", "s2", { direct: false, isGM: true });
  assert.equal(gmPlan.legs[0].hazards.length, 1, "planCourse(isGM: true) должен показывать gmOnly зоны ГМу");
});

test("6. Beastman & abhuman/mutant archetypes available in both Loyalist and Renegade/Heretic, Chaos-god subraces switch to Heretic", async () => {
  const { archetypesFor } = await import("../module/apps/chargen/constants.mjs");
  const { handleOriginClick } = await import("../module/apps/chargen/events-click-origin.mjs");

  for (const rk of ["beastman", "harpy", "naga", "replicant", "yigori", "ogryn", "ratling", "squat", "splice"]) {
    const all = archetypesFor(rk);
    const loyal = all.filter(([k]) => k.startsWith("loyal") || k === "skitarii");
    const nonLoy = all.filter(([k]) => !k.startsWith("loyal"));
    assert.ok(loyal.length >= 2, `Раса ${rk} должна иметь лоялистские архетипы (получено ${loyal.length})`);
    assert.ok(nonLoy.length >= 3, `Раса ${rk} должна иметь ренегатские/хаоситские архетипы (получено ${nonLoy.length})`);
  }

  // Зверолюд без субрасы: 4 лоялистских + 6 хаоситских/ренегатских
  const bm = archetypesFor("beastman");
  assert.equal(bm.filter(([k]) => k.startsWith("loyal")).length, 4);
  assert.equal(bm.filter(([k]) => !k.startsWith("loyal")).length, 6);

  // Выбор субрасы Зверолюда (Кхорнгор) при align=loyalist автоматически переводит в heretic
  const mockApp = {
    S: { raceKey: "beastman", subKey: "", align: "loyalist", virtue: "valour", faith: "imperial", patronSaint: "x", prayers: ["a"], miracle: "b", loyAffil: "r", loyOrigin: "o", loyPick: ["ws"], charShifts: [] },
    sheet: { _creationBonusRolls: () => 2 },
    _pastKey: () => "",
    _charShiftLimit: () => 2,
    _syncAspirationTables: () => {},
    _dropUnavailableArch: () => {},
    _invalidateGear: () => {},
    _invalidateTraining: () => {},
    _pointBuyLeft: () => 0,
    _newSets: () => {},
    render: () => {}
  };
  await handleOriginClick(mockApp, null, { sub: "khorngor" });
  assert.equal(mockApp.S.align, "heretic", "Выбор субрасы Бога Хаоса (Кхорнгор) должен переключать мировоззрение с loyalist на heretic");
  assert.equal(mockApp.S.virtue, "");
  assert.equal(mockApp.S.faith, "");
});
