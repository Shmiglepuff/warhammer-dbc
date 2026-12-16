// tests/protectorate-time-and-aeldari-pact.test.mjs
// Регрессионные тесты:
// 1. Протекторат: ручное управление днями цикла, учёт межпланетных/варп перелётов и тумблер отключения.
// 2. Пактовые элитные архетипы (Вампир, Мейстер, Ревенант, Когитор) на Аэльдари и встроенная панель на «Способностях».

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { defaultProtectorateState } from "../module/constants/protectorate.mjs";
import { normalizeProtectorateState } from "../module/apps/protectorate/state.mjs";
import {
  addDaysToCycle,
  adjustDaysInCycle,
  setDaysInCycle,
  setTrackTravelDays
} from "../module/apps/protectorate/actions.mjs";
import { orbitShip } from "../module/apps/sector-fleet.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { eliteRaceMatch } from "../module/helpers/elites.mjs";
import { eliteReqRows, eliteCharParts } from "../module/sheets/character/elite-requirements.mjs";
import { EliteBecomeMixin, resolveEntryPatronGod } from "../module/sheets/character/elite-become.mjs";
import { splitTopLevel } from "../module/sheets/character/shared.mjs";
import {
  CORE_ELITE_ENGINES,
  getEngineDefsForActor,
  getEngineState,
  setEngineStage,
  updateEngineCounter,
  spendEngineAction
} from "../module/automation/apps/elite-engine-hub.mjs";
import {
  coreEnginesPanelContext,
  hasChaosPactElite
} from "../module/automation/apps/elite-hub/sheet-panel.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function setupProtectorateEnv(initialState = {}) {
  const store = new Map();
  store.set("warhammer-dbc.protectorateState", normalizeProtectorateState(initialState));
  const messages = [];
  const notifications = [];
  let worldTime = 0;

  globalThis.game = {
    user: { id: "gm1", isGM: true },
    users: { activeGM: { id: "gm1", isGM: true } },
    settings: {
      settings: new Map([["warhammer-dbc.protectorateState", {}]]),
      get(ns, key) { return store.get(`${ns}.${key}`); },
      async set(ns, key, val) { store.set(`${ns}.${key}`, val); return val; }
    },
    time: {
      async advance(sec) { worldTime += sec; }
    },
    actors: new Map()
  };
  globalThis.ui = {
    notifications: {
      info: (m) => notifications.push({ level: "info", m }),
      warn: (m) => notifications.push({ level: "warn", m }),
      error: (m) => notifications.push({ level: "error", m })
    }
  };
  globalThis.ChatMessage = {
    getSpeaker: () => ({}),
    async create(data) { messages.push(data); return data; }
  };
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
      // Детерминированный результат: 3 для Nd5 (3 суток), 4 для 1d10 (4 часа).
      this.total = /d5/i.test(this.formula) ? 3 : 4;
      return this;
    }
  };

  return {
    getState: () => store.get("warhammer-dbc.protectorateState"),
    messages,
    notifications,
    getWorldTime: () => worldTime
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. ПРОТЕКТОРАТ: ДНИ ЦИКЛА, МЕЖПЛАНЕТНЫЕ ПЕРЕЛЁТЫ И ТУМБЛЕР УЧЁТА
// ═════════════════════════════════════════════════════════════════════════════

test("Protectorate: default state has trackTravelDays = true and normalizer preserves false", () => {
  const def = defaultProtectorateState();
  assert.equal(def.trackTravelDays, true);
  assert.equal(normalizeProtectorateState({}).trackTravelDays, true);
  assert.equal(normalizeProtectorateState({ trackTravelDays: false }).trackTravelDays, false);
  assert.equal(normalizeProtectorateState({ trackTravelDays: true }).trackTravelDays, true);
});

test("Protectorate: adjustDaysInCycle, setDaysInCycle, and trackTravelDays toggle work and clamp >= 0", async () => {
  const env = setupProtectorateEnv({ daysInCycle: 10, cycleDays: 90, trackTravelDays: true });

  assert.equal(await adjustDaysInCycle(15), true);
  assert.equal(env.getState().daysInCycle, 25);

  assert.equal(await adjustDaysInCycle(-10), true);
  assert.equal(env.getState().daysInCycle, 15);

  assert.equal(await adjustDaysInCycle(-50), true);
  assert.equal(env.getState().daysInCycle, 0);

  // Отмотать ниже нуля — no-op (false)
  assert.equal(await adjustDaysInCycle(-5), false);
  assert.equal(env.getState().daysInCycle, 0);

  assert.equal(await setDaysInCycle(42), true);
  assert.equal(env.getState().daysInCycle, 42);

  // Отрицательное значение клампится в 0
  assert.equal(await setDaysInCycle(-12), true);
  assert.equal(env.getState().daysInCycle, 0);

  // При trackTravelDays = true перелёт засчитывается
  assert.equal(await addDaysToCycle(7, { fromTravel: true }), true);
  assert.equal(env.getState().daysInCycle, 7);

  // Отключаем учёт перелётов
  assert.equal(await setTrackTravelDays(false), true);
  assert.equal(env.getState().trackTravelDays, false);

  // Перелёт игнорируется, ручное добавление продолжает работать
  assert.equal(await addDaysToCycle(12, { fromTravel: true }), false);
  assert.equal(env.getState().daysInCycle, 7);
  assert.equal(await adjustDaysInCycle(5), true);
  assert.equal(env.getState().daysInCycle, 12);
});

test("Protectorate: orbitShip adds inter-planetary travel days matching chat card and respects trackTravelDays", async () => {
  const env = setupProtectorateEnv({ daysInCycle: 5, cycleDays: 90, trackTravelDays: true });

  const ship = { id: "ship1", name: "Рассвет Вольного", type: "ship", system: { shipRelation: "player" } };
  const bodyA = { id: "b1", name: "Аврелия", system: { bodyType: "planet", zone: "innerCauldron", parentId: "" } };
  const bodyB = { id: "b2", name: "Терминус", system: { bodyType: "planet", zone: "outerReaches", parentId: "" } };
  const bodyC = { id: "b3", name: "Орбиталь", system: { bodyType: "station", zone: "outerReaches", parentId: "" } };
  const sysItems = new Map([[bodyA.id, bodyA], [bodyB.id, bodyB], [bodyC.id, bodyC]]);
  const sysActor = { id: "sys1", name: "Пратус", type: "starSystem", items: sysItems };
  globalThis.game.actors.set(ship.id, ship);
  globalThis.game.actors.set(sysActor.id, sysActor);

  const A = { ships: { ship1: { sys: "sys1", body: "b1" } } };
  const ctx = { A, saveAtlas: async () => {} };

  // Перелёт между зонами: Roll("2d5") = 3 суток → чат пишет "3 сут." и Протекторат +3 сут.
  await orbitShip(ctx, "ship1", sysActor, "b2");
  assert.equal(env.getState().daysInCycle, 8);
  assert.match(env.messages.at(-1).content, /3 сут\./);
  assert.match(env.messages.at(-1).content, /Протекторат: <b>\+3 сут\.<\/b>/);

  // Перелёт внутри одной зоны (часы, 0 суток): Протекторат не прибавляет сутки
  await orbitShip(ctx, "ship1", sysActor, "b3");
  assert.equal(env.getState().daysInCycle, 8);
  assert.match(env.messages.at(-1).content, /4 ч/);

  // Отключаем учёт перелётов: межзонный перелёт не меняет daysInCycle
  await setTrackTravelDays(false);
  await orbitShip(ctx, "ship1", sysActor, "b1");
  assert.equal(env.getState().daysInCycle, 8);
  assert.match(env.messages.at(-1).content, /3 сут\./);
  assert.doesNotMatch(env.messages.at(-1).content, /Протекторат:/);
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. ПАКТОВЫЕ ЭЛИТНЫЕ АРХЕТИПЫ ДЛЯ АЭЛЬДАРИ И ВСТРОЕННАЯ ПАНЕЛЬ НА «СПОСОБНОСТЯХ»
// ═════════════════════════════════════════════════════════════════════════════

function makeAeldariActor(overrides = {}) {
  const actor = {
    id: overrides.id || "ael-1",
    type: "character",
    name: overrides.name || "Ирикиар",
    isOwner: true,
    system: {
      race: overrides.race || "azuriane",
      subrace: overrides.subrace || "",
      archetype: overrides.archetype || "Ирикиар (Воин Храма)",
      alignment: overrides.alignment ?? "",
      patronGod: overrides.patronGod ?? "",
      eliteArchetype: overrides.eliteArchetype || "",
      eliteArchetypes: overrides.eliteArchetypes || [],
      wounds: { value: 12, max: 12 },
      woundsBonusTotal: 0,
      corruption: { value: 10 },
      insanity: { value: 0 },
      psyker: { rating: 0 },
      fate: { value: 2, max: 2, burned: 0 },
      experience: { current: 5000, spent: 0, spentElite: 0 },
      characteristics: {
        ws: { total: 45, bonus: 4 }, bs: { total: 45, bonus: 4 },
        s: { total: 35, bonus: 3 }, t: { total: 35, bonus: 3 },
        ag: { total: 50, bonus: 5 }, int: { total: 45, bonus: 4 },
        per: { total: 40, bonus: 4 }, wp: { total: 45, bonus: 4 },
        fel: { total: 35, bonus: 3 }, inf: { total: 35, bonus: 3 }
      }
    },
    items: overrides.items || [],
    flags: overrides.flags || {},
    async update(patch) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts.at(-1)] = v;
      }
    },
    async createEmbeddedDocuments(_type, docs) {
      const created = docs.map((d, idx) => ({
        ...d,
        id: `it_${this.items.length + idx}`,
        getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
      }));
      this.items.push(...created);
      return created;
    },
    async deleteEmbeddedDocuments(_type, ids) {
      this.items = this.items.filter(i => !ids.includes(i.id));
    }
  };
  return actor;
}

test("Вампир (Slaanesh Pact) is registered in CORE_ELITE_ENGINES with canon stage 0..5 scaling", async () => {
  setupProtectorateEnv();
  const def = CORE_ELITE_ENGINES["Вампир"];
  assert.ok(def, "Вампир engine definition missing");
  assert.equal(def.god, "Слаанеш");
  assert.equal(def.theme, "slaanesh");
  assert.deepEqual(def.stageCaps.maxThirst, [6, 9, 12, 15, 18, 24]);

  const actor = makeAeldariActor({ race: "drukhari", eliteArchetypes: ["Вампир"] });
  assert.deepEqual(getEngineDefsForActor(actor).map(d => d.key), ["Вампир"]);

  await setEngineStage(actor, "Вампир", 2);
  await updateEngineCounter(actor, "Вампир", "thirst", 5, { exact: true });
  const res = await spendEngineAction(actor, "Вампир", 2); // Принять Боевую форму (3 Жажды)
  assert.equal(res.ok, true);
  assert.equal(res.state.counters.thirst, 2);
  assert.equal(res.state.toggles.combatForm, true);
  assert.equal(getEngineState(actor, "Вампир").caps.psyRating, 3);
});

test("Aeldari (Azuriane) can take all 4 Pact Elite Archetypes with automatic Chaos Patronage and inline sheet panel", async () => {
  setupProtectorateEnv();
  globalThis.game.packs = { get: () => null };

  const expectedGods = {
    "Вампир": "slaanesh",
    "Мейстер": "nurgle",
    "Ревенант": "khorne",
    "Когитор": "tzeentch"
  };

  for (const [name, godKey] of Object.entries(expectedGods)) {
    const entry = ELITE_ARCHETYPES.find(e => e.name === name);
    assert.ok(entry, `Missing elite entry: ${name}`);
    const actor = makeAeldariActor({ race: "azuriane" });
    assert.equal(eliteRaceMatch(entry, actor), true, `${name} must match Azuriane`);
    assert.equal(resolveEntryPatronGod(entry)?.key, godKey);

    // До Становления требование «Покровительство ...» = false
    const reqBefore = eliteReqRows(entry, actor).find(r => /Покровительство/i.test(r.text));
    assert.equal(reqBefore?.ok, false);

    const sheet = Object.create(EliteBecomeMixin.prototype);
    sheet.actor = actor;
    await sheet._applyElite(
      entry,
      { mode: "replace", grant: true, grantGear: false, xp: true, applyPatron: true },
      eliteCharParts(entry.charBonus),
      splitTopLevel(entry.freeTraits || "")
    );

    assert.equal(actor.system.eliteArchetype, name);
    assert.equal(actor.system.alignment, "");
    assert.equal(actor.system.patronGod, godKey);
    assert.equal(hasChaosPactElite(actor), true);

    // После Становления требование «Покровительство ...» = true
    const reqAfter = eliteReqRows(entry, actor).find(r => /Покровительство/i.test(r.text));
    assert.equal(reqAfter?.ok, true);

    // Встроенная панель на вкладке «Способности» отображается с 6 стадиями Пакта (0..5)
    const panel = coreEnginesPanelContext(actor);
    assert.ok(panel, `coreEnginesPanelContext must be non-null for Aeldari ${name}`);
    assert.equal(panel.count, 1);
    assert.equal(panel.engines[0].key, name);
    assert.equal(panel.engines[0].hasStages, true);
    assert.equal(panel.engines[0].stages.length, 6);
  }
});

test("Templates hide Loyalist/Renegade/Heretic alignment selector for Aeldari branches and expose inline core-engine-card partial on Abilities tab", () => {
  const headerHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/header.hbs"), "utf8");
  const abilHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-abilities.hbs"), "utf8");
  const coreCardHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/core-engine-card.hbs"), "utf8");
  const loaderJs = fs.readFileSync(path.join(ROOT, "module/helpers/template-loader.mjs"), "utf8");

  assert.match(headerHbs, /\{\{#unless isAeldariBranch\}\}\s*<label[^>]*>\s*<span[^>]*>Мировоззрение/);
  assert.doesNotMatch(headerHbs, /Хаос \/ Пакт|Путь Аэльдари|Изгой \/ Корсар/);
  assert.match(abilHbs, /core-engine-card\.hbs/);
  assert.match(coreCardHbs, /data-ce-stage/);
  assert.match(loaderJs, /core-engine-card\.hbs/);
});
