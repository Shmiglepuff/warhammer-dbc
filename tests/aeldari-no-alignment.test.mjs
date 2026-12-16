import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { AELDARI_BRANCHES, isAeldariBranch } from "../module/constants/aeldari-branches.mjs";
import { RACES, isImperialLoyalist } from "../module/constants/races.mjs";
import { fateTerm } from "../module/helpers/utils.mjs";
import { _charLabel } from "../module/sheets/character/shared.mjs";
import { eliteRaceMatch } from "../module/helpers/elites.mjs";
import {
  specialTalentCostXP,
  virtueCatForItem,
  virtueCatForChar,
  virtueCatForSkill
} from "../module/constants/advancement.mjs";
import { wheelTheme } from "../module/apps/action-wheel/view.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { prepareCreationContext, applyCreationActorState } from "../module/sheets/character/creation/apply-actor-state.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function makeBaseActor(race, extraSystem = {}, items = []) {
  return {
    id: `ael-${race}`,
    type: "character",
    name: `Test ${race}`,
    items,
    flags: {},
    system: {
      race,
      subrace: "",
      alignment: "",
      patronGod: "",
      virtue: "",
      possessed: false,
      possession: { manifested: false },
      archetype: "",
      eliteArchetype: "",
      eliteArchetypes: [],
      characteristics: {
        ws: { base: 30 }, bs: { base: 30 }, s: { base: 30 }, t: { base: 30 },
        ag: { base: 35 }, int: { base: 35 }, per: { base: 35 }, wp: { base: 40 },
        fel: { base: 30 }, inf: { base: 35 }
      },
      wounds: { value: 12, max: 12, critical: 0 },
      fate: { value: 1, max: 1, base: 1, burned: 0 },
      deadMight: { value: 0, max: 0 },
      corruption: { value: 0, threshold: 0 },
      insanity: { value: 0, threshold: 0 },
      skills: {},
      groupSkills: {},
      ...extraSystem
    },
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
    }
  };
}

test("All 5 Aeldari branches ignore Loyalist/Renegade/Heretic alignment across fateTerm, _charLabel, wheelTheme, elites, and Imperial Loyalist checks", () => {
  for (const race of AELDARI_BRANCHES) {
    assert.equal(isAeldariBranch(race), true);
    for (const staleAlign of ["", "loyalist", "renegade", "heretic"]) {
      const actor = makeBaseActor(race, { alignment: staleAlign, patronGod: "nurgle", virtue: "fortitude" });

      assert.equal(isImperialLoyalist(actor), false, `${race} (${staleAlign}) must never be Imperial Loyalist`);
      assert.equal(_charLabel("inf", staleAlign, race), "Влияние", `${race} (${staleAlign}) must never rename Влияние to Бесчестие`);

      const term = fateTerm(actor.system);
      if (race === "drukhari") {
        assert.equal(term.plural, "Очки Боли");
      } else {
        assert.equal(term.plural, "Очки Судьбы", `${race} (${staleAlign}) must use Очки Судьбы, never Бесчестье`);
      }

      assert.equal(wheelTheme(actor), "", `${race} (${staleAlign}) must not get Imperial theme-loyal on Action Wheel`);
      assert.equal(eliteRaceMatch({ race: "Любая имперская" }, actor), false, `${race} (${staleAlign}) must not match Imperial elites`);
      assert.equal(specialTalentCostXP(actor, "Sound Constitution"), 100, `${race} (${staleAlign}) must not get Nurgle/Fortitude discount`);
    }
  }

  // Half-Eldar still participates in Loyalist/Renegade/Heretic alignment normally
  assert.equal(isAeldariBranch("halfEldar"), false);
  assert.equal(_charLabel("inf", "heretic", "halfEldar"), "Бесчестие");
  assert.equal(fateTerm({ race: "halfEldar", alignment: "heretic" }).plural, "Очки Бесчестья");
  assert.equal(isImperialLoyalist(makeBaseActor("halfEldar", { alignment: "loyalist" })), true);
  assert.equal(wheelTheme(makeBaseActor("halfEldar", { alignment: "loyalist" })), "theme-loyal");
});

test("Aeldari ignore Loyalist Virtue XP mode even with stale alignment='loyalist'", () => {
  const prevGame = globalThis.game;
  globalThis.game = {
    settings: { get: (ns, key) => (ns === "warhammer-dbc" && key === "loyalVirtueXpMode") }
  };
  try {
    const az = makeBaseActor("azuriane", { alignment: "loyalist", virtue: "valour" });
    assert.equal(virtueCatForItem(az, "valour"), null);
    assert.equal(virtueCatForChar(az, "ws"), null);
    assert.equal(virtueCatForSkill(az, ["ws"]), null);

    const human = makeBaseActor("human", { alignment: "loyalist", virtue: "valour" });
    assert.equal(virtueCatForItem(human, "valour"), "ally");
    assert.equal(virtueCatForChar(human, "ws"), "ally");
    assert.equal(virtueCatForSkill(human, ["ws"]), "ally");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Derived character data neutralizes stale Chaos Possession and Imperial Blessed elite on Aeldari", () => {
  const az = makeBaseActor("azuriane", {
    alignment: "heretic",
    possessed: true,
    possession: { manifested: true },
    corruption: { value: 45, threshold: 0 },
    eliteArchetype: "Благословлённый",
    eliteArchetypes: [{ name: "Благословлённый", xp: 1000 }]
  });
  prepareCharacterData(az);
  assert.equal(az.system.possessionActive, null, "Aeldari must never activate Chaos Possession buffs");
  assert.equal(az.system.hasTrueFaith, false, "Aeldari must never gain Imperial Blessed True Faith");
  assert.equal(az.system.faithPoints.max, 0);
});

test("CharGen applyCreationActorState writes empty alignment and clears Chaos/Virtue fields for Aeldari branches, while preserving Half-Eldar alignment", async () => {
  const prevGame = globalThis.game;
  globalThis.game = { settings: { get: () => false } };
  const mkSheet = (actor) => ({
    actor,
    _resolveCreation: ({ raceKey }) => ({
      race: RACES[raceKey], sub: null, arch: null, past: null, pastKey: ""
    }),
    _creationCharSum: () => ({ ws: 30, bs: 30, s: 25, t: 25, ag: 35, int: 35, per: 35, wp: 40, fel: 30, inf: 25 }),
    _rollWoundsFormula: async () => 12
  });
  try {
    for (const race of AELDARI_BRANCHES) {
      const actor = makeBaseActor(race, { alignment: "heretic", patronGod: "slaanesh", virtue: "faith", possessed: true });
      const sheet = mkSheet(actor);
      const ctx = prepareCreationContext(sheet, { raceKey: race, alignment: "loyalist", startingXp: 1000 });
      await applyCreationActorState(sheet, ctx);
      assert.equal(actor.system.alignment, "", `${race} creation must store empty alignment`);
      assert.equal(actor.system.virtue, "", `${race} creation must clear virtue`);
      assert.equal(actor.system.patronGod, "", `${race} creation must clear patronGod`);
      assert.equal(actor.system.possessed, false, `${race} creation must clear possessed`);
    }

    const half = makeBaseActor("halfEldar");
    const halfSheet = mkSheet(half);
    const halfCtx = prepareCreationContext(halfSheet, { raceKey: "halfEldar", alignment: "renegade", startingXp: 1000 });
    await applyCreationActorState(halfSheet, halfCtx);
    assert.equal(half.system.alignment, "renegade", "Half-Eldar creation preserves chosen alignment");
  } finally {
    globalThis.game = prevGame;
  }
});

test("header.hbs hides both alignment classes and alignment dropdown for isAeldariBranch", () => {
  const headerHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/header.hbs"), "utf8");
  assert.match(headerHbs, /\{\{#unless isAeldariBranch\}\}\{\{#if \(eq system\.alignment "heretic"\)\}\} chaos-aligned/);
  assert.match(headerHbs, /\{\{#unless isAeldariBranch\}\}\s*<label class="cg-field">\s*<span class="cg-k">Мировоззрение<\/span>/);
  assert.doesNotMatch(headerHbs, /Путь Аэльдари|Изгой \/ Корсар|Хаос \/ Пакт/);
});
