// tests/mega-pillar3a-warp-loot.test.mjs
// Регрессионные и архитектурные тесты Pillar 3A:
// Симулятор Варп-перехода + Сундук Трофеев и Кузница Приобретения.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  WARP_VOYAGE_SETTING,
  WARP_ROUTE_STABILITY,
  ASTRONOMICAN_VISIBILITY,
  WARP_ENCOUNTERS_TABLE,
  extractSectorRoutes,
  computeWarpVoyagePlan,
  resolveWarpEncounter,
  simulateWarpVoyage,
  buildWarpVoyageChatHTML,
  applyWarpVoyageToShip,
  registerWarpVoyage
} from "../module/apps/warp-voyage.mjs";

import {
  LOOT_STASH_SETTING,
  ACQUISITION_AVAILABILITY,
  ACQUISITION_CRAFTSMANSHIP,
  ACQUISITION_SCALE,
  computeAcquisitionTest,
  readActorAcquisitionBase,
  createDefaultLootStash,
  normalizeLootStash,
  claimLootItemFromStash,
  splitStashCurrency,
  buildClaimedItemDocumentData,
  buildAcquisitionChatHTML,
  buildLootClaimChatHTML,
  registerLootAcquisition
} from "../module/apps/loot-acquisition.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Warp Voyage: stability, astronomican, 12-row encounters table cover 1..100 contiguously", () => {
  assert.equal(WARP_ROUTE_STABILITY.stable.navMod, 10);
  assert.equal(WARP_ROUTE_STABILITY.known.navMod, 0);
  assert.equal(WARP_ROUTE_STABILITY.uncharted.navMod, -10);
  assert.equal(WARP_ROUTE_STABILITY.tempest.navMod, -20);
  assert.equal(WARP_ROUTE_STABILITY.rift.navMod, -30);

  assert.equal(ASTRONOMICAN_VISIBILITY.clear.navMod, 10);
  assert.equal(ASTRONOMICAN_VISIBILITY.obscured.navMod, -10);
  assert.equal(ASTRONOMICAN_VISIBILITY.blind.navMod, -30);

  assert.equal(WARP_ENCOUNTERS_TABLE.length, 12);
  let expectedMin = 1;
  for (const row of WARP_ENCOUNTERS_TABLE) {
    assert.equal(row.min, expectedMin, `Encounter ${row.id} should start at ${expectedMin}`);
    assert.ok(row.max >= row.min);
    assert.ok(["ok", "warn", "danger", "crit"].includes(row.severity));
    expectedMin = row.max + 1;
  }
  assert.equal(expectedMin, 101, "Encounters table must cover 1..100 cleanly");
});

test("Warp Voyage: computeWarpVoyagePlan computes threshold, modifiers, encounter count cap 6, and Gellar tier", () => {
  const navActor = {
    id: "nav1",
    name: "Леди Кассия",
    system: {
      characteristics: { int: { total: 45 } },
      groupSkills: { navigation: [{ name: "Варп", total: 62 }] }
    }
  };
  const shipActor = {
    id: "ship1",
    name: "Сияние Терры",
    type: "ship",
    system: { derived: { crewTalents: { warpNavBonus: 5 } } },
    items: [{ type: "component", name: "Поле Геллера", system: { kind: "gellar", quality: "best" } }]
  };

  const plan = computeWarpVoyagePlan({
    origin: "Сцинтилла",
    destination: "Порт Странствий",
    baseDays: 14,
    stabilityKey: "tempest",
    astronomicanKey: "obscured",
    veilLevel: 2,
    shipActor,
    navigatorActor: navActor,
    charted: false
  });

  // Base 62 + tempest(-20) + obscured(-10) + veil2(-20) + uncharted(-10) + ship(+5) = 7
  assert.equal(plan.navigatorBaseSkill, 62);
  assert.equal(plan.navMod, -55);
  assert.equal(plan.navigatorThreshold, 7);
  assert.equal(plan.gellarStrength, 10, "Best quality Gellar component infers +10");
  assert.equal(plan.estimatedDays, 28, "14 * 2.0 tempest multiplier");
  assert.equal(plan.encounterRolls, 3, "ceil(14/5) = 3");

  // Cap check: baseDays 1 -> 1, 5 -> 1, 6 -> 2, 30 -> 6, 90 -> 6
  assert.equal(computeWarpVoyagePlan({ baseDays: 1 }).encounterRolls, 1);
  assert.equal(computeWarpVoyagePlan({ baseDays: 5 }).encounterRolls, 1);
  assert.equal(computeWarpVoyagePlan({ baseDays: 6 }).encounterRolls, 2);
  assert.equal(computeWarpVoyagePlan({ baseDays: 30 }).encounterRolls, 6);
  assert.equal(computeWarpVoyagePlan({ baseDays: 90 }).encounterRolls, 6);

  // Critical Gellar tier when offline
  const critPlan = computeWarpVoyagePlan({ stabilityKey: "rift", veilLevel: 4, gellarStrength: -35 });
  assert.equal(critPlan.gellarTier.key, "critical");
});

test("Warp Voyage: resolveWarpEncounter applies Gellar & Veil shifts and clamps 1..100", () => {
  const calm = resolveWarpEncounter(15, { gellarStrength: 10, veilLevel: 0 });
  assert.equal(calm.effectiveRoll, 5);
  assert.equal(calm.id, "temporal_surge");
  assert.equal(calm.severity, "ok");
  assert.equal(calm.daysDelta, -2);
  assert.equal(calm.moraleDelta, 3);

  const daemon = resolveWarpEncounter(75, { gellarStrength: -20, veilLevel: 3 });
  // 75 + 15 (veil) + 20 (gellar) = 110 -> clamped 100
  assert.equal(daemon.effectiveRoll, 100);
  assert.equal(daemon.id, "daemonic_incursion");
  assert.equal(daemon.severity, "crit");
  assert.equal(daemon.hullDelta, -6);
  assert.equal(daemon.moraleDelta, -15);
  assert.equal(daemon.crewDelta, -12);
});

test("Warp Voyage: simulateWarpVoyage deterministic run & safe ship attrition application", async () => {
  const cleanPlan = computeWarpVoyagePlan({
    origin: "Терра",
    destination: "Марс",
    baseDays: 10,
    stabilityKey: "stable",
    astronomicanKey: "clear",
    gellarStrength: 10
  });
  // Nav threshold: 40 + 10 + 10 = 60. Roll 12 -> 5 DoS -> 0.5x estimatedDays (8 -> 4).
  // Two encounter rolls: 20 and 25 -> shifted -15 - 5 - 10 = -30 -> clamped 1 (temporal_surge: -2 days each)
  const cleanRolls = [12, 20, 25];
  let i = 0;
  const cleanRep = simulateWarpVoyage(cleanPlan, { rollFn: () => cleanRolls[i++] });
  assert.equal(cleanRep.navigation.success, true);
  assert.equal(cleanRep.navigation.deg, 5);
  assert.equal(cleanRep.status, "clean");
  assert.equal(cleanRep.actualDays, 1);
  assert.equal(cleanRep.totals.hullDelta, 0);
  assert.equal(cleanRep.totals.moraleDelta, 6);

  const harshPlan = computeWarpVoyagePlan({
    origin: "Кадия",
    destination: "Баал",
    baseDays: 15,
    stabilityKey: "rift",
    astronomicanKey: "blind",
    veilLevel: 3,
    gellarStrength: -15
  });
  // Nav roll 98 (critFail -> adds +1 encounter roll: 3 -> 4 rolls)
  const harshRolls = [98, 80, 90, 95, 99];
  let j = 0;
  const harshRep = simulateWarpVoyage(harshPlan, { rollFn: () => harshRolls[j++] });
  assert.equal(harshRep.navigation.success, false);
  assert.equal(harshRep.navigation.critFail, true);
  assert.equal(harshRep.encounters.length, 4);
  assert.equal(harshRep.status, "catastrophic");
  assert.ok(harshRep.totals.hullDelta < 0);
  assert.ok(harshRep.totals.crewDelta < 0);
  assert.ok(harshRep.actualDays > harshPlan.baseDays);

  // applyWarpVoyageToShip clamps to >= 0 and prevents double application
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const savedSettings = new Map([[`warhammer-dbc.${WARP_VOYAGE_SETTING}`, [harshRep]]]);
  let shipPatch = null;
  const shipStub = {
    id: "s1",
    name: "Гнев Императора",
    type: "ship",
    system: { hullIntegrity: { value: 10, max: 40 }, crew: { morale: 50, moraleMax: 100, population: 30 } },
    async update(patch) { shipPatch = patch; }
  };
  globalThis.ui = { notifications: { info() {}, warn() {} } };
  globalThis.game = {
    user: { isGM: true },
    settings: {
      settings: savedSettings,
      register(ns, key, def) { savedSettings.set(`${ns}.${key}`, def.default); },
      get(ns, key) { return savedSettings.get(`${ns}.${key}`); },
      async set(ns, key, val) { savedSettings.set(`${ns}.${key}`, val); }
    }
  };
  try {
    registerWarpVoyage();
    const res = await applyWarpVoyageToShip(harshRep, shipStub);
    assert.equal(res.ok, true);
    assert.equal(shipPatch["system.hullIntegrity.value"], 0, "Hull must clamp at 0");
    assert.ok(shipPatch["system.crew.morale"] >= 0);
    assert.ok(shipPatch["system.crew.population"] >= 0);

    const dup = await applyWarpVoyageToShip({ ...harshRep, appliedToShip: true }, shipStub);
    assert.equal(dup.ok, false, "Already applied report must not double-apply");
  } finally {
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

test("Warp Voyage: extractSectorRoutes gracefully handles null, single atlas, and multi-atlas _extra", () => {
  const empty = extractSectorRoutes(null);
  assert.deepEqual(empty, { routes: [], systems: [] });

  const mockAtlas = {
    _primaryMeta: { id: "primary", name: "Сектор Каликсида" },
    pos: { sysA: [100, 100], sysB: [425, 100] },
    routes: [{ id: "r1", a: "sysA", b: "sysB", kind: "unstable", note: "Опасный пролив" }],
    _extra: {
      imp: {
        _meta: { name: "Империум" },
        worlds: [
          { id: "terra", name: "Терра", x: 1000, y: 1000 },
          { id: "mars", name: "Марс", x: 1200, y: 1000 }
        ],
        routes: [{ id: "r2", a: "terra", b: "mars", kind: "stable", days: 4 }]
      }
    }
  };
  const mockActors = [
    { id: "sysA", type: "starSystem", name: "Сцинтилла", system: { sector: "Каликсида" } },
    { id: "sysB", type: "starSystem", name: "Футфолл", system: { sector: "Коронус" } }
  ];

  const extracted = extractSectorRoutes(mockAtlas, mockActors);
  assert.equal(extracted.routes.length, 2);
  assert.equal(extracted.systems.length, 4);

  const calixisRoute = extracted.routes.find(r => r.id === "r1");
  assert.equal(calixisRoute.origin, "Сцинтилла");
  assert.equal(calixisRoute.destination, "Футфолл");
  assert.equal(calixisRoute.stabilityKey, "tempest");
  assert.equal(calixisRoute.baseDays, 5, "325px / 65 = 5 days");

  const terraRoute = extracted.routes.find(r => r.id === "r2");
  assert.equal(terraRoute.origin, "Терра");
  assert.equal(terraRoute.destination, "Марс");
  assert.equal(terraRoute.stabilityKey, "stable");
  assert.equal(terraRoute.baseDays, 4);
});

test("Loot & Acquisition: computeAcquisitionTest math and actor Profit Factor / Infamy reading", () => {
  assert.equal(ACQUISITION_AVAILABILITY.ubiquitous.mod, 70);
  assert.equal(ACQUISITION_AVAILABILITY.scarce.mod, 0);
  assert.equal(ACQUISITION_AVAILABILITY.nearUnique.mod, -40);
  assert.equal(ACQUISITION_AVAILABILITY.unique.mod, -60);

  assert.equal(ACQUISITION_CRAFTSMANSHIP.poor.mod, 10);
  assert.equal(ACQUISITION_CRAFTSMANSHIP.common.mod, 0);
  assert.equal(ACQUISITION_CRAFTSMANSHIP.good.mod, -10);
  assert.equal(ACQUISITION_CRAFTSMANSHIP.best.mod, -30);

  assert.equal(ACQUISITION_SCALE.single.mod, 30);
  assert.equal(ACQUISITION_SCALE.standard.mod, 0);
  assert.equal(ACQUISITION_SCALE.vast.mod, -30);

  const calc = computeAcquisitionTest({
    baseScore: 45,
    availabilityKey: "veryRare",
    craftsmanship: "best",
    scale: "single",
    extraMod: 5,
    rarityDiscount: 10
  });
  // 45 + (-20) + (-30) + (+30) + (+5) + (+10) = 40 (totalMod = -5)
  assert.equal(calc.totalMod, -5);
  assert.equal(calc.threshold, 40);
  assert.equal(calc.breakdown.length, 6);

  const rtActor = { system: { isRogueTrader: true, alignment: "loyalist", profitFactor: 54, characteristics: { inf: { total: 30 } } } };
  const chaosActor = { system: { isRogueTrader: false, alignment: "heretic", profitFactor: 0, characteristics: { inf: { total: 48 } } } };
  assert.deepEqual(readActorAcquisitionBase(rtActor), { score: 54, source: "profitFactor", label: "Фактор Прибыли (54)" });
  assert.deepEqual(readActorAcquisitionBase(chaosActor), { score: 48, source: "infamy", label: "Бесчестье / Влияние (48)" });
  assert.equal(readActorAcquisitionBase(null).score, 40);
});

test("Loot & Acquisition: immutable claimLootItemFromStash, splitStashCurrency, and item payload building", () => {
  const initial = normalizeLootStash({
    name: "Трюм Крейсера",
    thrones: 1003,
    profitNote: "С рейда у Футфолла",
    items: [
      { id: "i1", name: "Болт-патроны", type: "ammo", quantity: 3, rarity: "scarce", img: "javascript:alert(1)" },
      { id: "i2", name: "Силовой клинок", type: "weapon", quantity: 1, rarity: "veryRare" }
    ]
  });

  assert.equal(initial.items[0].img, "icons/svg/chest.svg", "javascript: URL must be replaced by safe fallback");

  // Partial claim does not mutate initial
  const c1 = claimLootItemFromStash(initial, "i1", 1);
  assert.equal(c1.ok, true);
  assert.equal(c1.claimed.quantity, 1);
  assert.equal(c1.remainingQty, 2);
  assert.equal(c1.stash.items.find(x => x.id === "i1").quantity, 2);
  assert.equal(initial.items[0].quantity, 3, "Original stash must stay immutable");

  // Full claim removes item
  const c2 = claimLootItemFromStash(c1.stash, "i2", 1);
  assert.equal(c2.ok, true);
  assert.equal(c2.remainingQty, 0);
  assert.equal(c2.stash.items.length, 1);

  // Missing item fails cleanly
  const c3 = claimLootItemFromStash(c2.stash, "missing", 1);
  assert.equal(c3.ok, false);

  // Currency split with remainder
  const sp = splitStashCurrency(initial, 4);
  assert.equal(sp.ok, true);
  assert.equal(sp.perRecipient, 250);
  assert.equal(sp.remainder, 3);
  assert.equal(sp.distributedTotal, 1000);
  assert.equal(sp.stash.thrones, 3);
  assert.equal(initial.thrones, 1003, "Original stash thrones must remain unchanged");

  assert.equal(splitStashCurrency(initial, 0).ok, false);
  assert.equal(splitStashCurrency(createDefaultLootStash(), 3).ok, false);

  const docData = buildClaimedItemDocumentData(c2.claimed, 1);
  assert.equal(docData.name, "Силовой клинок");
  assert.equal(docData.type, "weapon");
  assert.equal(docData.system.availability, "2");
  assert.equal(docData.system.quantity, 1);
});

test("Loot & Acquisition: registerLootAcquisition registers partyLootStash setting safely", () => {
  const prevGame = globalThis.game;
  const registered = new Map();
  globalThis.game = {
    settings: {
      settings: registered,
      register(ns, key, cfg) { registered.set(`${ns}.${key}`, cfg); }
    }
  };
  try {
    registerLootAcquisition();
    assert.ok(registered.has(`warhammer-dbc.${LOOT_STASH_SETTING}`));
    assert.equal(registered.get(`warhammer-dbc.${LOOT_STASH_SETTING}`).scope, "world");
  } finally {
    globalThis.game = prevGame;
  }
});

test("XSS safety: chat builders escape malicious payloads across all fields", () => {
  const xss = `<script>alert("xss")</script><img src=x onerror="evil()">`;
  const rep = simulateWarpVoyage(computeWarpVoyagePlan({ origin: xss, destination: xss }), { rollFn: () => 50 });
  rep.shipName = xss;
  rep.navigatorName = xss;
  const wvHtml = buildWarpVoyageChatHTML(rep);
  assert.ok(!wvHtml.includes("<script>"));
  assert.ok(!wvHtml.includes("<img src=x"));
  assert.ok(wvHtml.includes("&lt;script&gt;"));

  const acqHtml = buildAcquisitionChatHTML({
    actorName: xss,
    itemName: xss,
    itemType: "weapon",
    calc: computeAcquisitionTest(),
    roll: 22,
    evalResult: { success: true, deg: 3 }
  });
  assert.ok(!acqHtml.includes("<script>"));
  assert.ok(!acqHtml.includes("<img src=x"));
  assert.ok(acqHtml.includes("&lt;script&gt;"));

  const claimHtml = buildLootClaimChatHTML({ actorName: xss, itemName: xss, quantity: 2, rarityLabel: xss });
  assert.ok(!claimHtml.includes("<script>"));
  assert.ok(!claimHtml.includes("<img src=x"));
});

test("Architectural & Quality Invariants: LOC limits, zero triple-stache, zero Cyrillic \\b/\\w, literal settings, Reliquary CSS", () => {
  const wvJs = fs.readFileSync(path.join(root, "module/apps/warp-voyage.mjs"), "utf8");
  const laqJs = fs.readFileSync(path.join(root, "module/apps/loot-acquisition.mjs"), "utf8");
  const wvHbs = fs.readFileSync(path.join(root, "templates/apps/warp-voyage.hbs"), "utf8");
  const laqHbs = fs.readFileSync(path.join(root, "templates/apps/loot-acquisition.hbs"), "utf8");
  const wvCss = fs.readFileSync(path.join(root, "styles/ui/warp-voyage.css"), "utf8");
  const laqCss = fs.readFileSync(path.join(root, "styles/ui/loot-acquisition.css"), "utf8");

  assert.ok(wvJs.split(/\r?\n/).length <= 650, `warp-voyage.mjs exceeds 650 lines (${wvJs.split(/\r?\n/).length})`);
  assert.ok(laqJs.split(/\r?\n/).length <= 650, `loot-acquisition.mjs exceeds 650 lines (${laqJs.split(/\r?\n/).length})`);
  assert.ok(wvHbs.split(/\r?\n/).length < 250, `warp-voyage.hbs must be < 250 lines (${wvHbs.split(/\r?\n/).length})`);
  assert.ok(laqHbs.split(/\r?\n/).length < 250, `loot-acquisition.hbs must be < 250 lines (${laqHbs.split(/\r?\n/).length})`);

  // Zero triple-stache in HBS
  assert.ok(!wvHbs.includes("{{{"), "warp-voyage.hbs must have zero {{{...}}}");
  assert.ok(!laqHbs.includes("{{{"), "loot-acquisition.hbs must have zero {{{...}}}");

  // Literal settings registration
  assert.ok(wvJs.includes('settings.register("warhammer-dbc", "warpVoyageHistory"'));
  assert.ok(laqJs.includes('settings.register("warhammer-dbc", "partyLootStash"'));

  // ensureStyle + decorateCogFrame
  assert.ok(wvJs.includes('ensureStyle("warp-voyage")'));
  assert.ok(laqJs.includes('ensureStyle("loot-acquisition")'));
  assert.ok(wvJs.includes("decorateCogFrame"));
  assert.ok(laqJs.includes("decorateCogFrame"));

  // Zero Cyrillic \b or \w regexes
  const cyrWordBoundaryRe = /\/[^/\n]*(?:\\[bwBW][^/\n]*[А-Яа-яЁё]|[А-Яа-яЁё][^/\n]*\\[bwBW])[^/\n]*\//;
  assert.ok(!cyrWordBoundaryRe.test(wvJs), "warp-voyage.mjs must not use \\b or \\w with Cyrillic");
  assert.ok(!cyrWordBoundaryRe.test(laqJs), "loot-acquisition.mjs must not use \\b or \\w with Cyrillic");

  // Reliquary CSS: zero white backgrounds & zero backdrop-filter & zero undefined --c-/--cr- tokens
  for (const [name, rawCss] of [["warp-voyage.css", wvCss], ["loot-acquisition.css", laqCss]]) {
    const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/background[^;]*:\s*(?:#fff\b|#ffffff\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255)/i.test(css), `${name} must not use white backgrounds`);
    assert.ok(!/backdrop-filter/i.test(css), `${name} must not use backdrop-filter`);
    assert.ok(!/var\(\s*--(?:c|cr)-/i.test(css), `${name} must not reference unverified --c-*/--cr-* tokens`);
  }
});
