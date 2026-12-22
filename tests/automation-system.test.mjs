// tests/automation-system.test.mjs
// Нативные интеграционные тесты системы warhammer-dbc, схемы defaults.mjs,
// автоматизации init.mjs и аудитора tools/validate-system.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

import * as talentMechanics from "../module/constants/talent-mechanics.mjs";
import * as eliteArchetypes from "../module/constants/elite-archetypes.mjs";
import * as mechSlugs from "../module/constants/mech-slugs.mjs";
import * as elitesHelper from "../module/helpers/elites.mjs";
import * as derivedCharacter from "../module/data/derived/character.mjs";
import * as testHelper from "../module/helpers/test.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import {
  NS,
  LEGACY_MODULE_ID,
  toSlug,
  hasItemBySlugOrPattern,
  actorHasElite
} from "../module/automation/core/utils.mjs";
import {
  AUTOMATION_SETTINGS_DEF,
  buildAutomationApi
} from "../module/automation/init.mjs";
import { registerTalentPack } from "../module/automation/rules/talent-pack.mjs";
import {
  DEFAULT_TARGET_DIR,
  auditSystem,
  formatReport,
  parseCliArgs,
  stripComments,
  extractModuleImports,
  detectImportCycles,
  validateManifest,
  validateWeaponPropsCrossCheck,
  validateElites,
  validateTalentMech,
  scanXssHeuristics,
  scanV14Readiness
} from "../tools/validate-system.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM_ROOT_DIR = path.resolve(__dirname, "..");

function makeCharacteristics(overrides = {}) {
  const keys = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
  const out = {};
  for (const k of keys) {
    out[k] = {
      base: 35,
      advance: 0,
      improvement: 0,
      supernatural: 0,
      cost: 0,
      ...(overrides[k] || {})
    };
  }
  return out;
}

// ── 1. Native modules, defaults.mjs & init.mjs wiring ────────────────────────
test("1. Нативные модули warhammer-dbc, defaults.mjs (frenzied/helpless/stupor) и init.mjs API валидны", () => {
  assert.ok(talentMechanics?.TALENT_MECH, "constants/talent-mechanics.mjs loaded");
  assert.ok(Array.isArray(eliteArchetypes?.ELITE_ARCHETYPES), "constants/elite-archetypes.mjs loaded");
  assert.equal(typeof mechSlugs?.itemHasMech, "function", "constants/mech-slugs.mjs loaded");
  assert.equal(typeof mechSlugs?.toTalentSlug, "function", "toTalentSlug exported");
  assert.equal(typeof elitesHelper?.hasElite, "function", "helpers/elites.mjs loaded");
  assert.equal(typeof elitesHelper?.calcEliteXpCost, "function", "calcEliteXpCost exported");
  assert.equal(typeof derivedCharacter?.prepareCharacterData, "function", "data/derived/character.mjs loaded");
  assert.equal(typeof derivedCharacter?.registerDerivedActorProvider, "function", "registerDerivedActorProvider exported");
  assert.equal(typeof testHelper?.evalTest, "function", "helpers/test.mjs loaded");
  assert.equal(typeof testHelper?.signedDeg, "function", "signedDeg exported");

  // defaults.mjs: character, daemon, demonPrince обязаны декларировать frenzied, helpless, stupor
  for (const actorType of ["character", "daemon", "demonPrince"]) {
    const cond = SYSTEM_DEFAULTS?.Actor?.[actorType]?.conditions;
    assert.ok(cond, `Missing conditions defaults for Actor.${actorType}`);
    assert.equal(cond.frenzied, false, `Actor.${actorType}.conditions.frenzied must default to false`);
    assert.equal(cond.helpless, false, `Actor.${actorType}.conditions.helpless must default to false`);
    assert.equal(cond.stupor, false, `Actor.${actorType}.conditions.stupor must default to false`);
  }

  // automation/init.mjs settings & API surface
  assert.equal(NS, "warhammer-dbc");
  assert.equal(LEGACY_MODULE_ID, "warhammer-dbc-automation");
  assert.equal(AUTOMATION_SETTINGS_DEF.length, 9);
  const api = buildAutomationApi();
  assert.equal(api.id, "warhammer-dbc");
  assert.equal(typeof api.applyDerivedEnhancements, "function");
  assert.equal(typeof api.toggleFrenzy, "function");
  assert.equal(typeof api.consumeAllAblativePools, "function");
  assert.equal(typeof api.undoDamageFromSnapshot, "function");
  assert.equal(typeof api.guardAndConsumeReactionOnClick, "function");
  assert.equal(typeof api.buildHotbarMacroSpec, "function");

  // Sanity-check helpers/test.mjs DoomBC evaluation rules
  const critOk = testHelper.evalTest(3, 40, { unnatural: 4 });
  assert.equal(critOk.success, true);
  assert.equal(critOk.critSuccess, true);
  assert.equal(critOk.unnaturalDeg, 2);
  assert.equal(critOk.deg, 6);

  const poisonedFail = testHelper.evalTest(88, 95, testHelper.testOpts({ system: { conditions: { poisoned: true } } }, "ws"));
  assert.equal(poisonedFail.critFail, true);
  assert.equal(poisonedFail.success, false);

  const zeroThresh = testHelper.evalTest(1, 0);
  assert.equal(zeroThresh.autoFail, true);
  assert.equal(zeroThresh.success, false);
});

// ── 2. registerDerivedActorProvider end-to-end with prepareCharacterData ────
test("2. registerDerivedActorProvider mutates synthetic actor inside prepareCharacterData and cleanly disposes", () => {
  const {
    prepareCharacterData,
    registerDerivedActorProvider,
    DERIVED_ACTOR_PROVIDERS
  } = derivedCharacter;

  const makeActor = () => ({
    type: "character",
    _source: { system: { fate: { max: 3 } } },
    system: {
      race: "human",
      alignment: "heretic",
      size: 0,
      characteristics: makeCharacteristics({
        ws: { base: 45 },
        bs: { base: 40 },
        t: { base: 40 },
        ag: { base: 40 },
        int: { base: 40 },
        wp: { base: 40 }
      }),
      fatigue: { value: 0, max: 0 },
      cognition: { value: 0, max: 0, regen: 0 },
      energy: { value: 2, max: 4 },
      fate: { value: 3, max: 3 },
      corruption: { value: 10, limit: 100 },
      insanity: { value: 0 },
      skills: {},
      groupSkills: {}
    },
    items: [
      { id: "na1", type: "trait", name: "Кибер-Панцирь", system: { slug: "natural-armour", effects: { armourAll: 5 } } }
    ]
  });

  const providerId = "__wda_native_integration_derived_test__";
  const countBefore = DERIVED_ACTOR_PROVIDERS.length;

  let dispose = registerDerivedActorProvider(providerId, (_actor, sys) => {
    sys.wdaIntegrationTag = "active-v1";
    sys.initiative = (sys.initiative || 0) + 3;
  });

  try {
    dispose = registerDerivedActorProvider(providerId, (_actor, sys) => {
      sys.wdaIntegrationTag = "active-v2";
      sys.initiative = (sys.initiative || 0) + 5;
    });
    assert.equal(DERIVED_ACTOR_PROVIDERS.filter(p => p.id === providerId).length, 1);

    const actor = makeActor();
    prepareCharacterData(actor);

    assert.equal(actor.system.absorption.toughnessBonus, 4);
    assert.equal(actor.system.absorption.armorOnly.body, 5);
    assert.equal(actor.system.absorption.body, 9);
    assert.equal(actor.system.movement.halfMove, 4);

    assert.equal(actor.system.wdaIntegrationTag, "active-v2");
    assert.equal(actor.system.initiative, 9);
  } finally {
    dispose();
  }

  assert.equal(DERIVED_ACTOR_PROVIDERS.length, countBefore);
  assert.equal(DERIVED_ACTOR_PROVIDERS.some(p => p.id === providerId), false);

  const actorAfterDispose = makeActor();
  prepareCharacterData(actorAfterDispose);
  assert.equal(actorAfterDispose.system.wdaIntegrationTag, undefined);
  assert.equal(actorAfterDispose.system.initiative, 4);
});

// ── 3. ELITE_ARCHETYPES (>= 150) & helpers/elites.mjs multi-elite scaling ───
test("3. ELITE_ARCHETYPES has >= 150 entries (incl. Загонщик) and helpers/elites.mjs scales multi-elites (x1, x2, x4)", () => {
  const { ELITE_ARCHETYPES } = eliteArchetypes;
  const {
    hasElite,
    calcEliteXpCost,
    eliteMultiplier,
    actorEliteList,
    parseEliteBaseXp,
    formatEliteSummary
  } = elitesHelper;

  assert.ok(ELITE_ARCHETYPES.length >= 150, `expected >= 150 elites, got ${ELITE_ARCHETYPES.length}`);
  assert.ok(ELITE_ARCHETYPES.some(e => e.name === "Загонщик"), "expected native elite 'Загонщик'");

  const witch = ELITE_ARCHETYPES.find(e => e.name === "Ведьма");
  assert.ok(witch, "expected live elite 'Ведьма'");
  assert.equal(parseEliteBaseXp(witch), 3500);

  assert.equal(eliteMultiplier(0), 1);
  assert.equal(eliteMultiplier(1), 2);
  assert.equal(eliteMultiplier(2), 4);

  const actor0 = { system: { race: "human", archetype: "Отступник", eliteArchetypes: [] } };
  const actor1 = {
    system: {
      race: "human",
      archetype: "Отступник",
      eliteArchetypes: [{ name: "Ведьма", xp: 2000, order: 0 }]
    }
  };
  const actor2 = {
    system: {
      race: "human",
      archetype: "Отступник",
      eliteArchetypes: [
        { name: "Ведьма", xp: 2000, order: 0 },
        { name: "Суккуб", xp: 6000, order: 1 }
      ]
    }
  };

  assert.equal(calcEliteXpCost(witch, actor0), 3500);
  assert.equal(calcEliteXpCost(witch, actor1), 7000);
  assert.equal(calcEliteXpCost(witch, actor2), 14000);

  assert.deepEqual(actorEliteList(actor2), ["Ведьма", "Суккуб"]);
  assert.equal(formatEliteSummary(actor2.system.eliteArchetypes), "Ведьма, Суккуб");
  assert.equal(hasElite(actor2, "Ведьма"), true);
  assert.equal(hasElite(actor2, /сукк/i), true);
  assert.equal(hasElite(actor2, "Архонт"), false);

  assert.equal(actorHasElite(actor2, "Ведьма"), true);
  assert.equal(actorHasElite(actor2, /сукк/i), true);
  assert.equal(actorHasElite(actor2, "Архонт"), false);

  const legacyActor = { system: { eliteArchetype: "Гемункул" } };
  assert.equal(hasElite(legacyActor, "Гемункул"), true);
  assert.equal(actorHasElite(legacyActor, "Гемункул"), true);
});

// ── 4. TALENT_MECH (>= 160) & 4 extension provider registries ───────────────
test("4. TALENT_MECH (>= 160) and all 4 provider registries accept extension providers cleanly", () => {
  const {
    TALENT_MECH,
    TEST_MOD_PROVIDERS,
    ATTACK_CTX_PROVIDERS,
    ROLL_FX_PROVIDERS,
    PSY_FX_PROVIDERS,
    talentTestMods,
    talentAttackContext,
    talentRollFx,
    talentPsyFx
  } = talentMechanics;

  assert.equal(typeof TALENT_MECH, "object");
  assert.ok(Object.keys(TALENT_MECH).length >= 120, `expected >= 120 static TALENT_MECH entries, got ${Object.keys(TALENT_MECH).length}`);
  const mergedMechPreview = {
    TALENT_MECH: { ...TALENT_MECH },
    TEST_MOD_PROVIDERS: [],
    ATTACK_CTX_PROVIDERS: [],
    ROLL_FX_PROVIDERS: [],
    PSY_FX_PROVIDERS: []
  };
  registerTalentPack(mergedMechPreview);
  assert.ok(Object.keys(mergedMechPreview.TALENT_MECH).length >= 160, `expected >= 160 merged TALENT_MECH entries after registerTalentPack, got ${Object.keys(mergedMechPreview.TALENT_MECH).length}`);
  assert.ok(Array.isArray(TEST_MOD_PROVIDERS) && !Object.isFrozen(TEST_MOD_PROVIDERS));
  assert.ok(Array.isArray(ATTACK_CTX_PROVIDERS) && !Object.isFrozen(ATTACK_CTX_PROVIDERS));
  assert.ok(Array.isArray(ROLL_FX_PROVIDERS) && !Object.isFrozen(ROLL_FX_PROVIDERS));
  assert.ok(Array.isArray(PSY_FX_PROVIDERS) && !Object.isFrozen(PSY_FX_PROVIDERS));

  const origCounts = {
    tm: Object.keys(TALENT_MECH).length,
    testMod: TEST_MOD_PROVIDERS.length,
    atkCtx: ATTACK_CTX_PROVIDERS.length,
    rollFx: ROLL_FX_PROVIDERS.length,
    psyFx: PSY_FX_PROVIDERS.length
  };

  const testTalentKey = "__WDA_Integration_Talent__";
  const testModProvider = (_actor, { skillKey }) =>
    skillKey === "awareness" ? [{ key: "wda-test-mod", label: "WDA Test Mod", mod: 15, auto: true }] : [];
  const atkCtxProvider = (_actor, _weapon, { isMelee }, res) => {
    if (!isMelee) {
      res.hit.push({ key: "wda-atk-hit", label: "WDA Ranged Bonus", mod: 10, auto: true });
      res.rerolls.push("WDA Reroll Reminder");
    }
  };
  const rollFxProvider = () => ({ dmg: 2, pen: 1, label: "WDA Roll Bonus" });
  const psyFxProvider = (_actor, _power, fx) => {
    fx.testMod += 5;
    fx.phenMod -= 10;
    fx.notes.push("WDA Psy Bonus");
  };

  try {
    TALENT_MECH[testTalentKey] = {
      test: [{ skill: ["awareness"], mod: 5, auto: true }]
    };
    TEST_MOD_PROVIDERS.push(testModProvider);
    ATTACK_CTX_PROVIDERS.push(atkCtxProvider);
    ROLL_FX_PROVIDERS.push(rollFxProvider);
    PSY_FX_PROVIDERS.push(psyFxProvider);

    const actor = {
      system: { characteristics: makeCharacteristics(), psyker: { rating: 4, currentRating: 4 } },
      items: [
        { type: "talent", name: `${testTalentKey} / Тест Интеграции`, system: {} }
      ]
    };
    const weapon = { name: "Болтер", system: { weaponType: "bolt", damage: "1d10+5" } };

    const mods = talentTestMods(actor, { skillKey: "awareness" });
    assert.ok(mods.some(m => m.key === `${testTalentKey}#0` && m.mod === 5));
    assert.ok(mods.some(m => m.key === "wda-test-mod" && m.mod === 15));

    const atkCtx = talentAttackContext(actor, weapon, { isMelee: false });
    assert.ok(atkCtx.hit.some(h => h.key === "wda-atk-hit" && h.mod === 10));
    assert.ok(atkCtx.rerolls.includes("WDA Reroll Reminder"));

    const rollFx = talentRollFx({ actor, weapon, isMelee: false, rofMode: "single", props: [], hit: true, toggles: [] });
    assert.ok(rollFx.dmg >= 2);
    assert.ok(rollFx.pen >= 1);
    assert.ok(rollFx.notes.includes("WDA Roll Bonus"));

    const psyFx = talentPsyFx(actor, { name: "Smite / Кара" });
    assert.equal(psyFx.testMod, 5);
    assert.equal(psyFx.phenMod, -10);
    assert.ok(psyFx.notes.includes("WDA Psy Bonus"));
  } finally {
    delete TALENT_MECH[testTalentKey];
    const remove = (arr, fn) => {
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    };
    remove(TEST_MOD_PROVIDERS, testModProvider);
    remove(ATTACK_CTX_PROVIDERS, atkCtxProvider);
    remove(ROLL_FX_PROVIDERS, rollFxProvider);
    remove(PSY_FX_PROVIDERS, psyFxProvider);
  }

  assert.equal(Object.keys(TALENT_MECH).length, origCounts.tm);
  assert.equal(TEST_MOD_PROVIDERS.length, origCounts.testMod);
  assert.equal(ATTACK_CTX_PROVIDERS.length, origCounts.atkCtx);
  assert.equal(ROLL_FX_PROVIDERS.length, origCounts.rollFx);
  assert.equal(PSY_FX_PROVIDERS.length, origCounts.psyFx);
});

// ── 5. mech-slugs.mjs parity with utils.mjs (toSlug / hasItemBySlugOrPattern)
test("5. mech-slugs.mjs (itemHasMech, toTalentSlug) matches utils.mjs (toSlug, hasItemBySlugOrPattern)", () => {
  const { itemHasMech, toTalentSlug, inferMechSlug } = mechSlugs;
  const { TALENT_MECH } = talentMechanics;

  const samples = [
    ["Mighty Shot / Меткий Выстрел (Heavy)", "mighty-shot"],
    ["Two-Weapon Wielder (Melee) / Парное Оружие", "two-weapon-wielder"],
    ["Armour-Monger / Бронник", "armour-monger"],
    ["Regeneration (3) / Регенерация (3)", "regeneration"],
    ["Mental Fortitude / Ментальная Стойкость", "mental-fortitude"],
    ["Hold Harder! / Держись Крепче!", "hold-harder"],
    ["Natural Armour (4) / Естественная Броня (4)", "natural-armour"],
    ["Oath of Moment / Клятва Момента", "oath-of-moment"],
    ["Virtual Memory / Виртуальная Память", "virtual-memory"],
    ["Power Cache / Запас Энергии", "power-cache"]
  ];

  for (const [name, expected] of samples) {
    assert.equal(toTalentSlug(name), expected, `toTalentSlug('${name}')`);
    assert.equal(toSlug(name), expected, `toSlug('${name}')`);
  }

  for (const key of Object.keys(TALENT_MECH)) {
    assert.equal(toSlug(key), toTalentSlug(key), `slug mismatch on TALENT_MECH key '${key}'`);
  }

  const renamedSlugItem = { type: "trait", name: "Хитиновый Панцирь", system: { slug: "natural-armour" } };
  const prefixedSlugItem = { type: "talent", name: "Железная Воля", system: { slug: "wda:mental-fortitude" } };
  const legacyNameItem = { type: "trait", name: "Machine (4) / Машина (4)", system: { slug: "" } };

  assert.equal(itemHasMech(renamedSlugItem, "natural-armour"), true);
  assert.equal(itemHasMech(prefixedSlugItem, "mental-fortitude"), true);
  assert.equal(itemHasMech(legacyNameItem, "machine"), true);
  assert.equal(inferMechSlug(legacyNameItem), "machine");

  const syntheticActor = { items: [renamedSlugItem, prefixedSlugItem, legacyNameItem] };
  assert.equal(hasItemBySlugOrPattern(syntheticActor, { slug: "natural-armour", types: ["trait"] }), true);
  assert.equal(hasItemBySlugOrPattern(syntheticActor, { slug: "mental-fortitude", types: ["talent"] }), true);
  assert.equal(hasItemBySlugOrPattern(syntheticActor, { slug: "machine", types: ["trait"] }), true);
  assert.equal(hasItemBySlugOrPattern(syntheticActor, { slug: "non-existent-slug" }), false);
});

// ── 6. Programmatic auditSystem(SYSTEM_ROOT_DIR) against warhammer-dbc ──────
test("6. auditSystem(warhammer-dbc) succeeds with 0 fatal errors, 0 broken imports, 0 cycles, and valid schema metrics", async () => {
  assert.equal(path.resolve(DEFAULT_TARGET_DIR), SYSTEM_ROOT_DIR);

  const result = await auditSystem(SYSTEM_ROOT_DIR);

  assert.equal(result.ok, true, `Expected 0 errors, got: ${JSON.stringify(result.errors)}`);
  assert.equal(result.errors.length, 0);

  const manifest = result.sections.manifest;
  assert.equal(manifest.id, "warhammer-dbc");
  assert.equal(manifest.missingEsmodules.length, 0);
  assert.equal(manifest.missingLanguages.length, 0);
  assert.equal(manifest.duplicatePacks.length, 0);
  assert.equal(manifest.invalidPackTypes.length, 0);
  assert.ok(manifest.packsCount >= 20);

  const imports = result.sections.imports;
  assert.ok(imports.filesScanned >= 200);
  assert.ok(imports.staticEdges > 0);
  assert.equal(imports.brokenImports.length, 0);
  assert.equal(imports.cycles.length, 0);

  const { weaponProperties, elites, talentMechanics: tmMetrics } = result.sections.libraries;
  assert.ok(weaponProperties.registryCount >= 80);
  assert.ok(weaponProperties.weaponsChecked >= 1000);
  assert.equal(weaponProperties.unknownProps.length, 0);
  assert.ok(elites.count >= 150, `expected >= 150 elites in audit, got ${elites.count}`);
  assert.equal(elites.duplicateNames.length, 0);
  assert.equal(elites.malformedTraitsCount, 0);
  assert.equal(elites.malformedTalentsCount, 0);
  assert.ok(tmMetrics.count >= 120, `expected >= 120 static talent mechanics in audit, got ${tmMetrics.count}`);
  assert.equal(tmMetrics.invalidEntries.length, 0);

  assert.equal(typeof result.sections.xss.totalHits, "number");
  assert.equal(typeof result.sections.v14Readiness.jqueryFind, "number");
  assert.equal(typeof result.sections.v14Readiness.whDialog, "number");
  assert.equal(result.sections.v14Readiness.rawNewDialog, 0);
  assert.ok(result.sections.v14Readiness.whDialog > 0);

  const formatted = formatReport(result);
  assert.ok(formatted.includes("SUMMARY: 0 error(s)"));
  assert.ok(formatted.includes("PASS"));
});

// ── 7. Pure unit tests for validate-system.mjs defect detectors ─────────────
test("7. validate-system.mjs detectors catch broken imports, cycles, bad schemas, XSS & raw AppV1 Dialogs", () => {
  const cli = parseCliArgs(["--target", "./custom-sys", "--json", "--strict"]);
  assert.equal(cli.json, true);
  assert.equal(cli.strict, true);
  assert.ok(cli.target.endsWith("custom-sys"));

  const sampleSrc = [
    `// import { fake } from "./commented.mjs";`,
    `/* export * from "./block-comment.mjs"; */`,
    `const doc = \`import x from "./inside-template.mjs";\`;`,
    `import { a,`,
    `  b } from "./real-a.mjs";`,
    `import "./side-effect.mjs";`,
    `const lazy = () => import("./lazy-b.mjs");`
  ].join("\n");
  const extracted = extractModuleImports(sampleSrc);
  assert.deepEqual(extracted.staticImports.map(x => x.spec), ["./real-a.mjs", "./side-effect.mjs"]);
  assert.deepEqual(extracted.dynamicImports.map(x => x.spec), ["./lazy-b.mjs"]);

  const cyclicAdj = new Map([
    ["a.mjs", ["b.mjs"]],
    ["b.mjs", ["c.mjs"]],
    ["c.mjs", ["a.mjs"]],
    ["d.mjs", ["e.mjs"]],
    ["e.mjs", []]
  ]);
  const cycles = detectImportCycles(cyclicAdj);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ["a.mjs", "b.mjs", "c.mjs", "a.mjs"]);

  const badManifest = validateManifest(SYSTEM_ROOT_DIR, {
    id: "test",
    esmodules: ["does-not-exist.mjs"],
    styles: [],
    languages: [{ lang: "en", path: "lang/missing.json" }],
    packs: [
      { name: "dup", type: "Item" },
      { name: "dup", type: "InvalidType" }
    ]
  });
  assert.ok(badManifest.errors.length >= 4);

  const badWp = validateWeaponPropsCrossCheck(
    { tearing: { key: "tearing", label: "Рвущее", en: "Tearing" } },
    [{ source: "test.mjs", itemName: "Chainsword", propKeys: ["tearing", "nonExistentProp"] }]
  );
  assert.equal(badWp.errors.length, 1);
  assert.equal(badWp.metrics.unknownProps[0].key, "nonExistentProp");

  const badElites = validateElites([
    { name: "DupElite", req: "2000 xp", traits: [["Ok", "desc"]], talents: [["T", 1, "Нет", "desc"]] },
    { name: "DupElite", req: "unknown text", traits: [["BrokenOnlyOne"]], talents: [["BadTier", "not-number", "Нет", "desc"]] }
  ]);
  assert.equal(badElites.metrics.duplicateNames.length, 1);
  assert.equal(badElites.metrics.malformedTraitsCount, 1);
  assert.equal(badElites.metrics.malformedTalentsCount, 1);
  assert.ok(badElites.errors.length >= 3);

  const badTm = validateTalentMech({
    "Bad Talent": { bogusKey: 123, roll: "not-a-fn" }
  });
  assert.equal(badTm.errors.length, 1);

  const xss = scanXssHeuristics([
    {
      relPath: "module/test.mjs",
      content: [
        "const ok1 = `<div>${esc(actor.name)}</div>`;",
        "const ok2 = `<div>${escHtml(item.name)}</div>`;",
        "const ok3 = `<a class=\"${cur === item.name ? 'on' : ''}\">ok</a>`;",
        "const bad = `<b>${actor.name}</b>`;"
      ].join("\n")
    }
  ]);
  assert.equal(xss.totalHits, 1);
  assert.equal(xss.hits[0].location, "module/test.mjs:4");

  const v14 = scanV14Readiness([
    { relPath: "module/shared.mjs", content: `export { WhDialog as Dialog } from "./helpers/dialog.mjs";` },
    { relPath: "module/migrated.mjs", content: `import { Dialog } from "./shared.mjs"; new Dialog({});` },
    { relPath: "module/legacy.mjs", content: `new Dialog({}); html.find(".btn"); $(".x"); Hooks.on("ready", () => {});` }
  ]);
  assert.equal(v14.whDialog, 1);
  assert.equal(v14.rawNewDialog, 1);
  assert.equal(v14.jqueryFind, 1);
  assert.equal(v14.jqueryDollar, 1);
  assert.equal(v14.hooksReadyOn, 1);
});

// ── 8. Regression test (LOW #24): nested quotes, comments & templates in ${...}
test("8. stripComments and extractModuleImports handle quoted braces and nested templates inside ${...}", () => {
  const oneLiner = 'const x = `${"}"}`; import "./real.mjs";';
  const oneLinerRes = extractModuleImports(oneLiner);
  assert.deepEqual(oneLinerRes.staticImports, [{ spec: "./real.mjs", line: 1 }]);

  const complexSrc = [
    'const a = `${"}"}`;',
    "const b = `${'}' + \"\\\"}\" + s.replace(/}/g, '')}`;",
    'const c = `outer ${',
    '  `inner ${"}"} // keep-in-template` +',
    "  '}' /* comment with } and ` */ +",
    '  ({ k: "}" }).k // line comment with }',
    '} tail`;',
    '/* import "./commented-after.mjs"; */',
    'import { foo } from "./real-after.mjs";',
    'const dyn = () => import("./lazy-after.mjs");'
  ].join("\n");

  const stripped = stripComments(complexSrc);
  const masked = stripComments(complexSrc, { maskTemplates: true });

  assert.equal(stripped.split("\n").length, complexSrc.split("\n").length);
  assert.equal(masked.split("\n").length, complexSrc.split("\n").length);

  assert.ok(stripped.includes("// keep-in-template"));
  assert.equal(stripped.includes("comment with }"), false);
  assert.equal(stripped.includes("line comment with }"), false);
  assert.equal(stripped.includes("./commented-after.mjs"), false);
  assert.ok(stripped.includes('import { foo } from "./real-after.mjs";'));

  const extracted = extractModuleImports(complexSrc);
  assert.deepEqual(extracted.staticImports, [{ spec: "./real-after.mjs", line: 9 }]);
  assert.deepEqual(extracted.dynamicImports, [{ spec: "./lazy-after.mjs", line: 10 }]);
});
