// tests/automation-apps.test.mjs
// Полный набор unit- и регрессионных тестов для elite-engine-hub.mjs, minion-manager.mjs и hotbar-macros.mjs.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MODULE_ID, LEGACY_MODULE_ID, getFlag } from "../module/automation/core/utils.mjs";
import {
  CORE_ELITE_ENGINES,
  canEditActor as canEditEliteActor,
  getEngineDefsForActor,
  computeEngineCaps,
  getEngineState,
  mutateEngineCounter,
  setEngineStage,
  updateEngineCounter,
  resetEngineState,
  toggleEngineFlag,
  addEngineListEntry,
  removeEngineListEntry,
  spendEngineAction,
  createEliteEngineHubClass
} from "../module/automation/apps/elite-engine-hub.mjs";
import {
  canEditActor as canEditMinionActor,
  getLinkedMinions,
  linkMinion,
  unlinkMinion,
  setMinionInitiativeSync,
  validateZagonshchikPackLimits,
  computeSharedInitiativeOrder,
  syncPackInitiativeInCombat,
  createMinionManagerClass
} from "../module/automation/apps/minion-manager.mjs";
import {
  buildHotbarMacroSpec,
  parseItemUuid,
  isHandledHotbarDrop,
  addSceneControlTools,
  registerSceneControlButtons,
  executeWeaponMacro,
  executeSkillMacro,
  executePowerMacro,
  executeCustomAction,
  CUSTOM_ACTION_SPECS
} from "../module/automation/apps/hotbar-macros.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makeActor(overrides = {}) {
  return {
    id: overrides.id ?? "actor-1",
    uuid: overrides.uuid ?? `Actor.${overrides.id ?? "actor-1"}`,
    name: overrides.name ?? "Тестовый Еретик",
    type: "character",
    system: {
      eliteArchetypes: overrides.eliteArchetypes ?? [],
      eliteArchetype: overrides.eliteArchetype ?? "",
      characteristics: {
        ws:  { total: 40, bonus: 4 },
        bs:  { total: 40, bonus: 4 },
        s:   { total: 40, bonus: 4 },
        t:   { total: 40, bonus: 4 },
        ag:  { total: 40, bonus: 4 },
        int: { total: 40, bonus: 4 },
        per: { total: 40, bonus: 4 },
        wp:  { total: 40, bonus: 4 },
        fel: { total: 40, bonus: 4 },
        inf: { total: 40, bonus: 4 },
        ...(overrides.characteristics || {})
      },
      wounds: overrides.wounds ?? { value: 14, max: 14, critical: 0 },
      fatigue: overrides.fatigue ?? { value: 0, max: 8 },
      conditions: overrides.conditions ?? {},
      ...(overrides.systemExtra || {})
    },
    items: overrides.items ?? [],
    flags: overrides.flags ?? {}
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. ELITE ENGINE HUB (CORE CHAOS + ЗАГОНЩИК)
// ═════════════════════════════════════════════════════════════════════════════

test("CORE_ELITE_ENGINES defines all 6 required engines and lazy AppV2 class is Node-safe", () => {
  const expected = ["Мейстер", "Ревенант", "Когитор", "Мастер Казней", "Тёмный Апостол", "Загонщик"];
  for (const key of expected) {
    assert.ok(CORE_ELITE_ENGINES[key], `Missing engine definition for ${key}`);
    assert.ok(Array.isArray(CORE_ELITE_ENGINES[key].spends) && CORE_ELITE_ENGINES[key].spends.length >= 4);
  }
  assert.equal(createEliteEngineHubClass(), null);
  assert.equal(createMinionManagerClass(), null);
});

test("Мейстер (Nurgle Pact): exact stage 0..5 scaling, clamping, and Stage 2 Оживление extra cost", async () => {
  const actor = makeActor({ eliteArchetypes: ["Мейстер"] });

  const expectedStages = [
    { maxPatients: 3, ablativeWounds: 7,  overhealCap: 0,  maxInjections: 7,  maxCultivation: 3, regen: 1 },
    { maxPatients: 3, ablativeWounds: 8,  overhealCap: 14, maxInjections: 7,  maxCultivation: 3, regen: 1 },
    { maxPatients: 4, ablativeWounds: 9,  overhealCap: 16, maxInjections: 9,  maxCultivation: 4, regen: 2 },
    { maxPatients: 5, ablativeWounds: 10, overhealCap: 18, maxInjections: 11, maxCultivation: 5, regen: 2 },
    { maxPatients: 6, ablativeWounds: 11, overhealCap: 20, maxInjections: 12, maxCultivation: 6, regen: 3 },
    { maxPatients: 7, ablativeWounds: 12, overhealCap: 22, maxInjections: 14, maxCultivation: 7, regen: 3 }
  ];

  for (let s = 0; s <= 5; s++) {
    const caps = computeEngineCaps(CORE_ELITE_ENGINES["Мейстер"], actor, s);
    for (const [k, v] of Object.entries(expectedStages[s])) {
      assert.equal(caps[k], v, `Stage ${s} cap ${k}`);
    }
  }
  assert.equal(computeEngineCaps("Мейстер", actor, -3).stage, 0);
  assert.equal(computeEngineCaps("Мейстер", actor, 99).stage, 5);

  await updateEngineCounter(actor, "Мейстер", "cultivation", 3, { exact: true });
  const tooEarly = await spendEngineAction(actor, "Мейстер", 2);
  assert.equal(tooEarly.ok, false);
  assert.equal(tooEarly.reason, "stage-too-low");
  assert.equal(tooEarly.requiredStage, 2);

  await setEngineStage(actor, "Мейстер", 2);
  await updateEngineCounter(actor, "Мейстер", "cultivation", 3, { exact: true });
  await updateEngineCounter(actor, "Мейстер", "injections", 5, { exact: true });
  const reviveRes = await spendEngineAction(actor, "Мейстер", 2);
  assert.equal(reviveRes.ok, true);
  assert.equal(reviveRes.state.counters.cultivation, 1);
  assert.equal(reviveRes.state.counters.injections, 4);

  const savedFlag = getFlag(actor, MODULE_ID, "eliteEngines.Мейстер");
  assert.equal(savedFlag.stage, 2);
  assert.equal(savedFlag.counters.cultivation, 1);
  assert.equal(savedFlag.counters.injections, 4);

  await updateEngineCounter(actor, "Мейстер", "cultivation", 4, { exact: true });
  await updateEngineCounter(actor, "Мейстер", "injections", 0, { exact: true });
  const noInj = await spendEngineAction(actor, "Мейстер", 2);
  assert.equal(noInj.ok, false);
  assert.equal(noInj.reason, "insufficient-resource");
  assert.equal(noInj.counter, "injections");
});

test("Ревенант (Khorne Pact): maxVengeance scaling, Sworn Enemies cap 8, Dread Form & Stage 3 Miraculous Escape", async () => {
  const actor = makeActor({ eliteArchetypes: ["Ревенант"] });
  const expectedVeng = [3, 4, 5, 6, 7, 8];
  for (let s = 0; s <= 5; s++) {
    assert.equal(computeEngineCaps("Ревенант", actor, s).maxVengeance, expectedVeng[s]);
  }

  for (let i = 1; i <= 8; i++) {
    const r = await addEngineListEntry(actor, "Ревенант", "swornEnemies", `Враг #${i}`);
    assert.equal(r.ok, true);
  }
  const dup = await addEngineListEntry(actor, "Ревенант", "swornEnemies", "враг #1");
  assert.equal(dup.ok, false);
  const ninth = await addEngineListEntry(actor, "Ревенант", "swornEnemies", "Враг #9");
  assert.equal(ninth.ok, false);
  assert.equal(ninth.reason, "list-full");
  assert.equal(getEngineState(actor, "Ревенант").lists.swornEnemies.length, 8);

  const rem = await removeEngineListEntry(actor, "Ревенант", "swornEnemies", 0);
  assert.equal(rem.ok, true);
  assert.equal(rem.state.lists.swornEnemies.length, 7);

  const lockedToggle = await toggleEngineFlag(actor, "Ревенант", "dreadForm", true);
  assert.equal(lockedToggle.ok, false);
  assert.equal(lockedToggle.reason, "stage-too-low");

  await setEngineStage(actor, "Ревенант", 2);
  const okToggle = await toggleEngineFlag(actor, "Ревенант", "dreadForm", true);
  assert.equal(okToggle.ok, true);
  assert.equal(okToggle.value, true);

  const lockedEscape = await spendEngineAction(actor, "Ревенант", 5);
  assert.equal(lockedEscape.ok, false);
  assert.equal(lockedEscape.reason, "stage-too-low");

  await setEngineStage(actor, "Ревенант", 3);
  await resetEngineState(actor, "Ревенант");
  assert.equal(getEngineState(actor, "Ревенант").counters.vengeance, 6);
  const okEscape = await spendEngineAction(actor, "Ревенант", 5);
  assert.equal(okEscape.ok, true);
  assert.equal(okEscape.state.counters.vengeance, 5);
});

test("Когитор (Tzeentch Pact): inspiration & meditation regen scaling and fatigue clear spend", async () => {
  const actor = makeActor({
    eliteArchetypes: ["Когитор"],
    fatigue: { value: 5, max: 9 }
  });
  let updatedPatch = null;
  actor.update = async (patch) => {
    updatedPatch = patch;
    if ("system.fatigue.value" in patch) actor.system.fatigue.value = patch["system.fatigue.value"];
  };

  const expectedInsp = [4, 5, 6, 7, 8, 9];
  const expectedRegen = [1, 1, 1, 2, 2, 3];
  for (let s = 0; s <= 5; s++) {
    const caps = computeEngineCaps("Когитор", actor, s);
    assert.equal(caps.maxInspiration, expectedInsp[s]);
    assert.equal(caps.regenPerMeditation, expectedRegen[s]);
  }

  const res = await spendEngineAction(actor, "Когитор", 4);
  assert.equal(res.ok, true);
  assert.equal(res.state.counters.inspiration, 3);
  assert.deepEqual(updatedPatch, { "system.fatigue.value": 0 });
  assert.equal(actor.system.fatigue.value, 0);
});

test("Динамические капы: Тёмный Апостол (F.b), Мастер Казней (P.b), Загонщик (P.b + Unnatural P (+2)) и legacy-чтение флагов", async () => {
  const apostle = makeActor({
    eliteArchetypes: ["Темный Апостол"],
    characteristics: { fel: { total: 55, bonus: 5 } },
    items: [{ type: "trait", name: "Unnatural Fellowship (+2)" }]
  });
  assert.equal(getEngineDefsForActor(apostle).map(d => d.key).join(","), "Тёмный Апостол");
  assert.equal(computeEngineCaps("Тёмный Апостол", apostle, 0).maxLitanies, 7);

  const exec = makeActor({
    eliteArchetypes: ["Мастер Казней"],
    characteristics: { per: { total: 52, bonus: 5 } }
  });
  assert.equal(computeEngineCaps("Мастер Казней", exec, 0).maxTrophies, 5);
  await updateEngineCounter(exec, "Мастер Казней", "trophies", 2, { exact: true });
  const markRes = await spendEngineAction(exec, "Мастер Казней", 1);
  assert.equal(markRes.ok, true);
  assert.equal(markRes.state.counters.trophies, 1);
  assert.equal(markRes.state.toggles.executionCharge, true);

  const zagonUnprepared = makeActor({
    eliteArchetypes: ["Загонщик"],
    characteristics: { per: { total: 48, bonus: 4 }, int: { total: 35, bonus: 3 } },
    items: [{ type: "trait", name: "Unnatural P (+2) / Сверхъест. Восприятие (+2)" }]
  });
  assert.equal(computeEngineCaps("Загонщик", zagonUnprepared, 0).maxPack, 6);

  const zagonPrepared = makeActor({
    eliteArchetypes: ["Загонщик"],
    characteristics: { per: { total: 48, bonus: 6 }, int: { total: 35, bonus: 3 } },
    systemExtra: { traitCharBonus: { per: 2 } },
    items: [{ type: "trait", name: "Unnatural P (+2)" }]
  });
  assert.equal(computeEngineCaps("Загонщик", zagonPrepared, 0).maxPack, 6);

  const s0 = getEngineState(zagonPrepared, "Загонщик");
  assert.equal(s0.counters.trophyNodes, 0);
  assert.equal(s0.counters.electroCharges, 3);
  assert.equal(s0.counters.aquilaReroll, 1);
  await toggleEngineFlag(zagonPrepared, "Загонщик", "triangulation", true);
  await toggleEngineFlag(zagonPrepared, "Загонщик", "mastiff1Machine", true);
  await addEngineListEntry(zagonPrepared, "Загонщик", "markedPrey", "Еретик-Снайпер");
  assert.equal(getEngineState(zagonPrepared, "Загонщик").toggles.triangulation, true);
  assert.equal(getEngineState(zagonPrepared, "Загонщик").toggles.mastiff1Machine, true);
  assert.deepEqual(getEngineState(zagonPrepared, "Загонщик").lists.markedPrey, ["Еретик-Снайпер"]);

  const r1 = await spendEngineAction(zagonPrepared, "Загонщик", 3); // Broken Aquila reroll (1 -> 0)
  assert.equal(r1.ok, true);
  assert.equal(r1.state.counters.aquilaReroll, 0);

  const r2 = await spendEngineAction(zagonPrepared, "Загонщик", 4); // Electro-carapace (3 -> 2)
  assert.equal(r2.ok, true);
  assert.equal(r2.state.counters.electroCharges, 2);

  const rFail = await spendEngineAction(zagonPrepared, "Загонщик", 3); // aquilaReroll now 0
  assert.equal(rFail.ok, false);
  assert.equal(rFail.reason, "insufficient-resource");
  assert.equal(rFail.required, 1);
  assert.equal(rFail.available, 0);

  // Legacy dual-read fallback for eliteEngines stored under warhammer-dbc-automation
  const legacyEngineActor = makeActor({
    eliteArchetypes: ["Мейстер", "Загонщик"],
    characteristics: { per: { total: 40, bonus: 4 } },
    flags: {
      [LEGACY_MODULE_ID]: {
        eliteEngines: {
          "Мейстер": { stage: 2, counters: { cultivation: 1, injections: 4 } },
          "Загонщик": { counters: { trophyNodes: 2 }, toggles: { triangulation: true }, lists: { markedPrey: ["Цель"] } }
        }
      }
    }
  });
  const legMeister = getEngineState(legacyEngineActor, "Мейстер");
  assert.equal(legMeister.stage, 2);
  assert.equal(legMeister.counters.cultivation, 1);
  const legZagon = getEngineState(legacyEngineActor, "Загонщик");
  assert.equal(legZagon.counters.trophyNodes, 2);
  assert.equal(legZagon.toggles.triangulation, true);
  assert.deepEqual(legZagon.lists.markedPrey, ["Цель"]);
});

test("mutateEngineCounter clamps to [0, max] immutably & multi-elite detection works for arrays and legacy strings", () => {
  const original = { key: "Мейстер", caps: { maxCultivation: 5 }, counters: { cultivation: 2 } };
  const over = mutateEngineCounter(original, "cultivation", 10, 5);
  const under = mutateEngineCounter(original, "cultivation", -9, 5);
  assert.equal(original.counters.cultivation, 2, "must not mutate original state");
  assert.equal(over.counters.cultivation, 5);
  assert.equal(under.counters.cultivation, 0);

  const multiArray = makeActor({ eliteArchetypes: ["Мейстер", "Загонщик"] });
  assert.deepEqual(getEngineDefsForActor(multiArray).map(d => d.key), ["Мейстер", "Загонщик"]);

  const multiLegacy = makeActor({ eliteArchetype: "Ревенант, Мастер Казней, Когитор" });
  assert.deepEqual(getEngineDefsForActor(multiLegacy).map(d => d.key), ["Ревенант", "Когитор", "Мастер Казней"]);
});

test("spendEngineAction escapes dynamic actor/spend HTML when posting chat cards", async () => {
  const posted = [];
  const prevChat = globalThis.ChatMessage;
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor.name }),
    create: async (data) => { posted.push(data); return data; }
  };
  try {
    const actor = makeActor({
      name: '<img src=x onerror="alert(1)">',
      eliteArchetypes: ["Загонщик"],
      characteristics: { per: { total: 40, bonus: 4 } }
    });
    const res = await spendEngineAction(actor, "Загонщик", 0);
    assert.equal(res.ok, true);
    assert.equal(posted.length, 1);
    assert.ok(!posted[0].content.includes("<img src=x"));
    assert.ok(!posted[0].content.includes("<script"));
  } finally {
    globalThis.ChatMessage = prevChat;
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. MINION & CYBER-MASTIFF MANAGER
// ═════════════════════════════════════════════════════════════════════════════

test("MinionManager: link, unlink, prevent duplicates, prevent self-linking, and legacy warhammer-dbc-automation fallback", async () => {
  const owner = makeActor({ id: "own-42", uuid: "Actor.own-42", name: "Арбитр Загонщик" });

  for (const selfRef of ["Actor.own-42", "own-42", "Scene.s1.Token.t1.Actor.own-42"]) {
    const res = await linkMinion(owner, { uuid: selfRef, alias: "Я сам" });
    assert.equal(res.ok, false);
    assert.equal(res.reason, "self-link");
  }
  assert.equal(getLinkedMinions(owner).length, 0);

  const r1 = await linkMinion(owner, {
    uuid: "Actor.m1",
    alias: "Кибермастиф Альфа",
    role: "mastiff",
    initiativeSync: true,
    isMastiff: true
  });
  assert.equal(r1.ok, true);
  assert.equal(getLinkedMinions(owner).length, 1);

  const dup = await linkMinion(owner, { uuid: "Actor.m1", alias: "Дубликат" });
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, "duplicate");

  const tog = await setMinionInitiativeSync(owner, "Actor.m1", false);
  assert.equal(tog.ok, true);
  assert.equal(getLinkedMinions(owner)[0].initiativeSync, false);

  const miss = await unlinkMinion(owner, "Actor.nonexistent");
  assert.equal(miss.ok, false);
  assert.equal(miss.reason, "not-found");

  const unl = await unlinkMinion(owner, "Actor.m1");
  assert.equal(unl.ok, true);
  assert.equal(getLinkedMinions(owner).length, 0);

  // Legacy dual-read fallback for minions stored under warhammer-dbc-automation.minions
  const legacyOwner = makeActor({
    flags: {
      [LEGACY_MODULE_ID]: {
        minions: [{ uuid: "Actor.legM", alias: "Старый Мастиф", role: "mastiff", isMastiff: true, initiativeSync: true }]
      }
    }
  });
  assert.equal(getLinkedMinions(legacyOwner).length, 1);
  assert.equal(getLinkedMinions(legacyOwner)[0].uuid, "Actor.legM");
});

test("validateZagonshchikPackLimits: 2-mastiff cap, plasma/melta turret warnings, shared reactions, triangulation size cap", async () => {
  const owner = makeActor({
    id: "zag-1",
    eliteArchetypes: ["Загонщик"],
    items: [
      { type: "talent", name: "Step Aside / Шаг в Сторону" }
    ]
  });

  const mastiff1 = makeActor({
    id: "m1",
    name: "Кибермастиф Рекс",
    items: [{ type: "weapon", name: "Челюсти-капкан", system: { weaponClass: "melee", weaponType: "primitive" } }]
  });
  const mastiff2 = makeActor({
    id: "m2",
    name: "Кибермастиф Фанг",
    items: [
      { type: "weapon", name: "Спинная плазма-турель", system: { weaponClass: "heavy", weaponType: "plasma" } },
      { type: "weapon", name: "Мельта-резак", system: { weaponClass: "basic", weaponType: "melta" } }
    ]
  });
  const mastiff3 = makeActor({ id: "m3", name: "Кибермастиф Третий" });
  const deadMastiff = makeActor({
    id: "m4",
    name: "Кибермастиф Выведенный",
    conditions: { dead: true }
  });

  const links1 = [{ uuid: "Actor.m1", alias: "Рекс", role: "mastiff", isMastiff: true }];
  const v1Ok = validateZagonshchikPackLimits(owner, links1, [mastiff1], { targetSize: 1 });
  assert.equal(v1Ok.isZagonshchik, true);
  assert.equal(v1Ok.valid, true);
  assert.equal(v1Ok.ok, true);
  assert.equal(v1Ok.activeMastiffs, 1);
  assert.equal(v1Ok.ownerReactions, 2);
  assert.equal(v1Ok.packReactionCap, 2);
  assert.equal(v1Ok.triangulationMaxSize, 1);
  assert.equal(v1Ok.triangulationValid, true);

  const v1TooBig = validateZagonshchikPackLimits(owner, links1, [mastiff1], { targetSize: 2 });
  assert.equal(v1TooBig.triangulationValid, false);
  assert.ok(v1TooBig.warnings.some(w => w.code === "triangulation-size-exceeded"));

  const links2 = [
    { uuid: "Actor.m1", alias: "Рекс", role: "mastiff", isMastiff: true },
    { uuid: "Actor.m2", alias: "Фанг", role: "mastiff", isMastiff: true },
    { uuid: "Actor.m4", alias: "Выведенный", role: "mastiff", isMastiff: true }
  ];
  const v2 = validateZagonshchikPackLimits(owner, links2, [mastiff1, mastiff2, deadMastiff], {
    targetSize: 1,
    usedPackReactions: 3
  });
  assert.equal(v2.activeMastiffs, 2);
  assert.equal(v2.valid, true);
  assert.equal(v2.triangulationMaxSize, 1);
  assert.equal(v2.triangulationValid, true);
  assert.equal(v2.forbiddenWeapons.length, 2);
  assert.ok(v2.warnings.some(w => w.code === "forbidden-mastiff-weapon" && w.weaponType === "plasma"));
  assert.ok(v2.warnings.some(w => w.code === "forbidden-mastiff-weapon" && w.weaponType === "melta"));
  assert.ok(v2.warnings.some(w => w.code === "pack-reactions-exceeded"));

  const v2Size2 = validateZagonshchikPackLimits(owner, links2, [mastiff1, mastiff2, deadMastiff], { targetSize: 2 });
  assert.equal(v2Size2.triangulationValid, false);

  const links3 = [
    { uuid: "Actor.m1", alias: "Рекс", role: "mastiff", isMastiff: true },
    { uuid: "Actor.m2", alias: "Фанг", role: "mastiff", isMastiff: true },
    { uuid: "Actor.m3", alias: "Третий", role: "mastiff", isMastiff: true }
  ];
  const v3 = validateZagonshchikPackLimits(owner, links3, [mastiff1, mastiff2, mastiff3]);
  assert.equal(v3.activeMastiffs, 3);
  assert.equal(v3.valid, false);
  assert.ok(v3.errors.some(e => e.code === "mastiff-cap-exceeded"));

  const stunnedOwner = makeActor({ eliteArchetypes: ["Загонщик"], conditions: { stunned: true } });
  const vStunned = validateZagonshchikPackLimits(stunnedOwner, [], []);
  assert.equal(vStunned.packReactionCap, 0);
  assert.equal(vStunned.triangulationMaxSize, 0);
});

test("computeSharedInitiativeOrder: exact -0.01 step ordering and skips unsynced minions", () => {
  const minions = [
    { uuid: "Actor.m1", alias: "Мастиф 1", role: "mastiff", initiativeSync: true, isMastiff: true },
    { uuid: "Actor.m2", alias: "Автономный", role: "minion", initiativeSync: false, isMastiff: false },
    { uuid: "Actor.m3", alias: "Мастиф 2", role: "mastiff", initiativeSync: true, isMastiff: true }
  ];
  const order = computeSharedInitiativeOrder(12.45, minions);
  assert.equal(order.length, 2);
  assert.equal(order[0].uuid, "Actor.m1");
  assert.equal(order[0].initiative, 12.44);
  assert.equal(order[1].uuid, "Actor.m3");
  assert.equal(order[1].initiative, 12.43);

  assert.deepEqual(computeSharedInitiativeOrder(NaN, minions), []);
  assert.deepEqual(computeSharedInitiativeOrder(null, minions), []);
  assert.deepEqual(computeSharedInitiativeOrder("", minions), []);
  assert.deepEqual(computeSharedInitiativeOrder(undefined, minions), []);
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. HOTBAR MACROS & SCENE CONTROLS
// ═════════════════════════════════════════════════════════════════════════════

test("buildHotbarMacroSpec builds valid macros for weapons, powers, drugs, gear, skills, and all custom actions", () => {
  const actor = makeActor({
    id: "act-9",
    items: [
      { id: "wpn-1", name: "Дробовик Арбитес", type: "weapon", img: "icons/svg/gun.svg" },
      { id: "psy-1", name: "Молния Варпа", type: "psychicPower", img: "icons/svg/lightning.svg" },
      { id: "tch-1", name: "Гимн Машины", type: "techPower", img: "icons/svg/sun.svg" },
      { id: "drg-1", name: "Френзон", type: "drug", img: "icons/svg/regen.svg" },
      { id: "tal-1", name: "Шаг в Сторону", type: "talent", img: "icons/svg/aura.svg" }
    ]
  });

  const wSpec = buildHotbarMacroSpec({ type: "Item", uuid: "Actor.act-9.Item.wpn-1" }, actor);
  assert.equal(wSpec.type, "script");
  assert.equal(wSpec.name, "Дробовик Арбитес");
  assert.ok(wSpec.command.includes("game.warhammerDBC?.automation ?? globalThis.wda"));
  assert.ok(wSpec.command.includes("executeWeaponMacro"));
  assert.ok(wSpec.command.includes("shiftKey"));
  assert.doesNotThrow(() => new Function(wSpec.command));

  const pSpec = buildHotbarMacroSpec({ type: "Item", uuid: "Actor.act-9.Item.psy-1" }, actor);
  assert.ok(pSpec.command.includes("executePowerMacro"));
  assert.doesNotThrow(() => new Function(pSpec.command));

  const tSpec = buildHotbarMacroSpec({ type: "Item", uuid: "Actor.act-9.Item.tch-1" }, actor);
  assert.ok(tSpec.command.includes("executePowerMacro"));
  assert.doesNotThrow(() => new Function(tSpec.command));

  const dSpec = buildHotbarMacroSpec({ type: "Item", uuid: "Actor.act-9.Item.drg-1" }, actor);
  assert.ok(dSpec.command.includes("executeDrugMacro"));
  assert.doesNotThrow(() => new Function(dSpec.command));

  const gSpec = buildHotbarMacroSpec({ type: "Item", uuid: "Actor.act-9.Item.tal-1" }, actor);
  assert.ok(gSpec.command.includes("executeItemMacro"));
  assert.doesNotThrow(() => new Function(gSpec.command));

  const sSpec = buildHotbarMacroSpec({
    type: "wda-skill",
    actorId: "act-9",
    skillKey: "awareness",
    label: "Бдительность"
  });
  assert.equal(sSpec.name, "Бдительность");
  assert.ok(sSpec.command.includes("executeSkillMacro"));
  assert.doesNotThrow(() => new Function(sSpec.command));

  for (const actionKey of Object.keys(CUSTOM_ACTION_SPECS)) {
    const aSpec = buildHotbarMacroSpec({ type: "wda-action", action: actionKey, actorId: "act-9" });
    assert.ok(aSpec, `Spec missing for ${actionKey}`);
    assert.equal(aSpec.type, "script");
    assert.ok(aSpec.command.includes("executeCustomAction"));
    assert.doesNotThrow(() => new Function(aSpec.command));
  }

  assert.equal(buildHotbarMacroSpec({ type: "Actor", uuid: "Actor.act-9" }), null);
  assert.equal(buildHotbarMacroSpec({ type: "wda-action", action: "unknown-xyz" }), null);
});

test("buildHotbarMacroSpec safely escapes quotes/backticks/newlines and supports both game.warhammerDBC.automation and globalThis.wda", async () => {
  const evilName = `Болтер "Гнев" 'Хаоса'\n\`\${process.exit(1)}\` */; globalThis.__PWNED__ = true; //\r\n\u2028\u2029`;
  const evilActorId = `act"'\`\n\\;\u2028globalThis.__PWNED__=true;//end`;
  const evilItemId = `itm"'\`\n\${1+1}\u2029tail`;

  const spec = buildHotbarMacroSpec({
    type: "Item",
    actorId: evilActorId,
    itemId: evilItemId,
    item: { id: evilItemId, name: evilName, type: "weapon", img: "icons/svg/sword.svg" }
  });

  assert.ok(spec);
  assert.ok(!spec.name.includes("\n"), "macro display name should not contain raw newlines");
  assert.ok(!spec.name.includes("\r"));

  // 1) Primary path: game.warhammerDBC.automation
  const fn = new Function("game", "ui", "event", spec.command);
  const calls = [];
  const fakeGame = {
    warhammerDBC: {
      automation: {
        executeWeaponMacro: async (...args) => { calls.push(["native", ...args]); return true; }
      }
    }
  };
  await fn(fakeGame, { notifications: { warn: () => {} } }, { shiftKey: true });

  assert.equal(globalThis.__PWNED__, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "native");
  assert.equal(calls[0][1], evilActorId);
  assert.equal(calls[0][2], evilItemId);
  assert.deepEqual(calls[0][3], { quick: true });

  // 2) Fallback path: globalThis.wda when game.warhammerDBC.automation is absent
  const prevWda = globalThis.wda;
  globalThis.wda = {
    executeWeaponMacro: async (...args) => { calls.push(["wda", ...args]); return true; }
  };
  try {
    const fnNoEvent = new Function("game", "ui", spec.command);
    await fnNoEvent({}, { notifications: { warn: () => {} } });
    assert.equal(calls.length, 2);
    assert.equal(calls[1][0], "wda");
    assert.equal(calls[1][1], evilActorId);
    assert.equal(calls[1][2], evilItemId);
    assert.deepEqual(calls[1][3], { quick: false });
  } finally {
    if (prevWda === undefined) delete globalThis.wda;
    else globalThis.wda = prevWda;
  }
});

test("isHandledHotbarDrop, addSceneControlTools (Foundry v13 Array & v14 Record), and module/boot/ui.mjs wiring", () => {
  assert.equal(isHandledHotbarDrop({ type: "Item", uuid: "Actor.a1.Item.i1" }), true);
  assert.equal(isHandledHotbarDrop({ type: "Item", uuid: "Item.worldOnly" }), false);
  assert.equal(isHandledHotbarDrop({ type: "wda-action", action: "elite-hub" }), true);
  assert.equal(isHandledHotbarDrop({ type: "wda-action", action: "bogus" }), false);
  assert.equal(isHandledHotbarDrop({ type: "wda-skill", skillKey: "dodge" }), true);
  assert.equal(isHandledHotbarDrop({ type: "Macro", uuid: "Macro.m1" }), false);

  const v13Controls = [{ name: "token", tools: [{ name: "select" }] }];
  addSceneControlTools(v13Controls);
  addSceneControlTools(v13Controls);
  assert.deepEqual(v13Controls[0].tools.map(t => t.name), ["select", "wda-elite-hub", "wda-minion-manager"]);
  assert.equal(typeof v13Controls[0].tools[1].onClick, "function");
  assert.equal("onChange" in v13Controls[0].tools[1], false);

  const v14Controls = {
    tokens: {
      name: "tokens",
      tools: {
        select: { name: "select", order: 1 },
        measure: { name: "measure", order: 10 }
      }
    }
  };
  addSceneControlTools(v14Controls);
  addSceneControlTools(v14Controls);
  const hubTool = v14Controls.tokens.tools["wda-elite-hub"];
  const minTool = v14Controls.tokens.tools["wda-minion-manager"];
  assert.ok(hubTool);
  assert.ok(minTool);
  assert.equal(typeof hubTool.onChange, "function");
  assert.equal(typeof minTool.onChange, "function");
  assert.equal("onClick" in hubTool, false, "v14 object tool must not define deprecated onClick");
  assert.equal("onClick" in minTool, false, "v14 object tool must not define deprecated onClick");
  assert.equal(hubTool.order, 11);
  assert.equal(minTool.order, 12);

  // Check native boot/ui.mjs integrates addSceneControlTools cleanly
  const bootUiSrc = fs.readFileSync(path.resolve(__dirname, "../module/boot/ui.mjs"), "utf8");
  assert.match(bootUiSrc, /import\s*\{\s*addSceneControlTools\s*\}\s*from\s*["']\.\.\/automation\/apps\/hotbar-macros\.mjs["']/);
  assert.match(bootUiSrc, /addSceneControlTools\(controls\)/);
});

test("QA Regression #8: registerSceneControlButtons registers once and refreshes rendered ui.controls", () => {
  const prevHooks = globalThis.Hooks;
  const prevUi = globalThis.ui;
  const hooks = [];
  const renderCalls = [];
  globalThis.Hooks = { on: (name, fn) => { hooks.push({ name, fn }); return hooks.length; } };
  globalThis.ui = { controls: { rendered: true, render: (opts) => renderCalls.push(opts) } };
  try {
    const first = registerSceneControlButtons();
    const second = registerSceneControlButtons();
    assert.equal(first, true);
    assert.equal(second, false, "second call must be idempotent");
    assert.equal(hooks.length, 1);
    assert.equal(hooks[0].name, "getSceneControlButtons");
    assert.deepEqual(renderCalls, [{ reset: true }]);

    const controls = { tokens: { tools: { select: { order: 3 } } } };
    hooks[0].fn(controls);
    assert.equal(controls.tokens.tools["wda-elite-hub"].order, 4);
    assert.equal("onClick" in controls.tokens.tools["wda-elite-hub"], false);
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.ui = prevUi;
  }
});

test("QA Regression #13: unlinked synthetic token actorUuid hotbar macros resolve to token actor, not prototype", async () => {
  const tokenActorUuid = "Scene.sc1.Token.tok2.Actor.proto1";
  const itemUuid = `${tokenActorUuid}.Item.wpn1`;

  const parsed = parseItemUuid(itemUuid);
  assert.equal(parsed.actorUuid, tokenActorUuid);
  assert.equal(parsed.actorId, "proto1");
  assert.equal(parsed.itemId, "wpn1");
  assert.equal(parsed.isToken, true);

  const wpnProto = { id: "wpn1", name: "Болтер (Прототип)", type: "weapon", system: {} };
  const wpnToken = { id: "wpn1", name: "Болтер (Токен #2)", type: "weapon", system: {} };

  const calls = [];
  const protoActor = makeActor({ id: "proto1", uuid: "Actor.proto1", name: "Прототип", items: [wpnProto] });
  protoActor.sheet = { _showAttackDialog: async (it) => { calls.push(["proto", it.name]); } };

  const tokenActor = makeActor({ id: "proto1", uuid: tokenActorUuid, name: "Боец #2", items: [wpnToken] });
  tokenActor.sheet = { _showAttackDialog: async (it) => { calls.push(["token2", it.name]); } };

  const spec = buildHotbarMacroSpec({ type: "Item", uuid: itemUuid }, tokenActor);
  assert.ok(spec);
  assert.equal(spec.flags[MODULE_ID].actorUuid, tokenActorUuid);
  assert.ok(spec.command.includes(JSON.stringify(tokenActorUuid)));

  const prevGame = globalThis.game;
  const prevFromUuidSync = globalThis.fromUuidSync;
  globalThis.game = {
    actors: new Map([["proto1", protoActor]]),
    user: { character: protoActor }
  };
  globalThis.fromUuidSync = (u) => (u === tokenActorUuid ? tokenActor : null);
  try {
    const res = await executeWeaponMacro(tokenActorUuid, "wpn1", { quick: false });
    assert.equal(res.ok, true);
    assert.equal(res.actor, tokenActor);
    assert.deepEqual(calls, [["token2", "Болтер (Токен #2)"]]);

    const missingRes = await executeWeaponMacro("Scene.sc1.Token.deleted.Actor.proto1", "wpn1", { quick: false });
    assert.equal(missingRes.ok, false);
    assert.equal(missingRes.reason, "no-actor");
  } finally {
    globalThis.game = prevGame;
    globalThis.fromUuidSync = prevFromUuidSync;
  }
});

test("QA Regression #13: two unlinked Cyber-Mastiff tokens from same prototype sync distinct initiatives", async () => {
  const owner = makeActor({ id: "zag-1", uuid: "Actor.zag-1", name: "Загонщик", eliteArchetypes: ["Загонщик"] });
  const mAUuid = "Scene.s1.Token.tA.Actor.protoM";
  const mBUuid = "Scene.s1.Token.tB.Actor.protoM";

  const mastiffA = makeActor({
    id: "protoM",
    uuid: mAUuid,
    name: "Кибермастиф А",
    items: [{ type: "weapon", name: "Челюсти", system: { weaponClass: "melee", weaponType: "primitive" } }]
  });
  const mastiffB = makeActor({
    id: "protoM",
    uuid: mBUuid,
    name: "Кибермастиф Б",
    items: [{ type: "weapon", name: "Плазменная турель", system: { weaponClass: "heavy", weaponType: "plasma" } }]
  });

  await linkMinion(owner, { uuid: mAUuid, alias: "Кибермастиф А", role: "mastiff", isMastiff: true, initiativeSync: true });
  await linkMinion(owner, { uuid: mBUuid, alias: "Кибермастиф Б", role: "mastiff", isMastiff: true, initiativeSync: true });

  const val = validateZagonshchikPackLimits(owner, null, [mastiffA, mastiffB]);
  assert.equal(val.activeMastiffs, 2);
  assert.equal(val.forbiddenWeapons.length, 1);
  assert.equal(val.forbiddenWeapons[0].minionName, "Кибермастиф Б");

  const initCalls = [];
  const combat = {
    combatants: [
      { id: "cb-own", actorId: "zag-1", actor: owner, initiative: 11.40, isOwner: true },
      { id: "cb-mA", actorId: "protoM", actor: mastiffA, token: { uuid: "Scene.s1.Token.tA" }, name: "Мастиф А", initiative: 5, isOwner: true },
      { id: "cb-mB", actorId: "protoM", actor: mastiffB, token: { uuid: "Scene.s1.Token.tB" }, name: "Мастиф Б", initiative: 4, isOwner: true }
    ],
    setInitiative: async (cbId, init) => { initCalls.push([cbId, init]); }
  };

  const prevGame = globalThis.game;
  const prevFromUuid = globalThis.fromUuid;
  globalThis.game = { user: { id: "gm1", isGM: true }, users: { activeGM: { id: "gm1" } } };
  globalThis.fromUuid = async (u) => (u === mAUuid ? mastiffA : u === mBUuid ? mastiffB : null);
  try {
    const syncRes = await syncPackInitiativeInCombat(owner, combat);
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.updated.length, 2);
    assert.deepEqual(initCalls, [
      ["cb-mA", 11.39],
      ["cb-mB", 11.38]
    ]);
  } finally {
    globalThis.game = prevGame;
    globalThis.fromUuid = prevFromUuid;
  }
});

test("QA Regression #15: executeSkillMacro preserves derived .total (misc/trait/AE) and fallback Frenzy/Fear text", async () => {
  const calls = [];
  const posted = [];
  const actor = makeActor({
    id: "sk-1",
    characteristics: { per: { total: 45, bonus: 4 }, int: { total: 40, bonus: 4 } },
    systemExtra: {
      fearRating: 3,
      skills: {
        awareness: { rank: "trained", misc: 15, total: 70 }
      },
      groupSkills: {
        commonLore: [{ name: "imperium", rank: "knows", misc: 25, total: 65 }]
      }
    }
  });
  actor.sheet = {
    _rollSkill: async (label, total, charKey) => { calls.push([label, total, charKey]); }
  };
  actor.update = async (patch) => {
    if ("system.conditions.frenzied" in patch) actor.system.conditions.frenzied = patch["system.conditions.frenzied"];
  };

  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  globalThis.game = {
    actors: new Map([["sk-1", actor]]),
    user: { character: actor }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor: a }) => ({ alias: a.name }),
    create: async (data) => { posted.push(data); return data; }
  };
  try {
    const r1 = await executeSkillMacro("sk-1", "awareness");
    assert.equal(r1.ok, true);
    assert.equal(r1.total, 70, "must preserve derived skill .total including misc/trait/AE");

    const r2 = await executeSkillMacro("sk-1", "commonLore:imperium");
    assert.equal(r2.ok, true);
    assert.equal(r2.total, 65, "must preserve derived group skill .total");

    assert.deepEqual(calls, [
      ["Бдительность", 70, "per"],
      ["Общие знания: imperium", 65, "int"]
    ]);

    const fr = await executeCustomAction("frenzy", "sk-1");
    assert.equal(fr.ok, true);
    assert.ok(posted[0].content.includes("+10 WS, S, T, W; −20 BS, I, F"));

    const fear = await executeCustomAction("fear-aura", "sk-1");
    assert.equal(fear.ok, true);
    assert.equal(fear.normalMod, -20);
    assert.equal(fear.importantMod, -10);
    assert.ok(posted[1].content.includes("обычные NPC"));
    assert.ok(posted[1].content.includes("важные NPC"));
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("QA Regression #18: non-owner permission guards block mutations while active GM is allowed", async () => {
  const prevGame = globalThis.game;
  globalThis.game = {
    user: { id: "player-2", isGM: false },
    users: { activeGM: { id: "gm-1" } }
  };
  try {
    const foreignActor = makeActor({
      id: "for-1",
      eliteArchetypes: ["Мейстер", "Загонщик"],
      characteristics: { per: { total: 50, bonus: 5 } }
    });
    foreignActor.isOwner = false;

    assert.equal(canEditEliteActor(foreignActor), false);
    assert.equal(canEditMinionActor(foreignActor), false);

    assert.equal((await spendEngineAction(foreignActor, "Загонщик", 0)).reason, "no-permission");
    assert.equal((await setEngineStage(foreignActor, "Мейстер", 3)).reason, "no-permission");
    assert.equal((await updateEngineCounter(foreignActor, "Загонщик", "whistles", -1)).reason, "no-permission");
    assert.equal((await resetEngineState(foreignActor, "Загонщик")).reason, "no-permission");
    assert.equal((await toggleEngineFlag(foreignActor, "Загонщик", "triangulation", true)).reason, "no-permission");
    assert.equal((await addEngineListEntry(foreignActor, "Загонщик", "markedPrey", "Цель")).reason, "no-permission");
    assert.equal((await removeEngineListEntry(foreignActor, "Загонщик", "markedPrey", 0)).reason, "no-permission");
    assert.equal((await linkMinion(foreignActor, { uuid: "Actor.m99", alias: "Мастиф" })).reason, "no-permission");
    assert.equal((await unlinkMinion(foreignActor, "Actor.m99")).reason, "no-permission");
    assert.equal((await setMinionInitiativeSync(foreignActor, "Actor.m99", false)).reason, "no-permission");
    assert.deepEqual(foreignActor.flags, {}, "non-owner mutations must leave flags untouched");

    globalThis.game = {
      user: { id: "gm-1", isGM: true },
      users: { activeGM: { id: "gm-1" } }
    };
    assert.equal(canEditEliteActor(foreignActor), true);
    assert.equal(canEditMinionActor(foreignActor), true);
    assert.equal((await spendEngineAction(foreignActor, "Загонщик", 0)).ok, true);
    assert.equal((await linkMinion(foreignActor, { uuid: "Actor.m99", alias: "Мастиф" })).ok, true);
  } finally {
    globalThis.game = prevGame;
  }
});

test("runtime macro executors: executeWeaponMacro, executeSkillMacro, executePowerMacro delegate to sheet methods", async () => {
  const calls = [];
  const wpn = { id: "w1", name: "Болтер", type: "weapon", system: { damage: "1d10+5", penetration: 4 } };
  const psy = { id: "p1", name: "Молния", type: "psychicPower", system: {} };
  const tech = { id: "t1", name: "Гимн", type: "techPower", system: {} };
  const actor = makeActor({
    id: "exec-1",
    characteristics: { per: { total: 45, bonus: 4 } },
    systemExtra: { skills: { awareness: { rank: "trained" } } },
    items: [wpn, psy, tech]
  });
  actor.sheet = {
    _showAttackDialog: async (item) => { calls.push(["attack", item.id]); },
    _rollSkill: async (label, total, charKey) => { calls.push(["skill", label, total, charKey]); },
    _showManifestDialog: async (item) => { calls.push(["psy", item.id]); },
    _activateTechMiracle: async (item) => { calls.push(["tech", item.id]); }
  };

  const prevGame = globalThis.game;
  globalThis.game = {
    actors: new Map([["exec-1", actor]]),
    user: { character: actor }
  };
  try {
    const rWpn = await executeWeaponMacro("exec-1", "w1", { quick: false });
    assert.equal(rWpn.ok, true);
    assert.equal(rWpn.mode, "dialog");

    const rSkill = await executeSkillMacro("exec-1", "awareness");
    assert.equal(rSkill.ok, true);
    assert.equal(rSkill.total, 55);

    const rPsy = await executePowerMacro("exec-1", "p1");
    assert.equal(rPsy.ok, true);
    assert.equal(rPsy.mode, "psychic-dialog");

    const rTech = await executePowerMacro("exec-1", "t1");
    assert.equal(rTech.ok, true);
    assert.equal(rTech.mode, "tech-dialog");

    assert.deepEqual(calls, [
      ["attack", "w1"],
      ["skill", "Бдительность", 55, "per"],
      ["psy", "p1"],
      ["tech", "t1"]
    ]);
  } finally {
    globalThis.game = prevGame;
  }
});

test("QA Regression #13 & #18: AppV2 window IDs use UUID, updateActor ignores unrelated NPCs, and _replaceHTML preserves scrollTop", async () => {
  const prevFoundry = globalThis.foundry;
  const prevHooks = globalThis.Hooks;
  const hooks = new Map();
  let hookSeq = 0;

  class MockAppV2 {
    constructor(opts = {}) {
      this.options = opts;
      this.id = opts.id || "";
      this.rendered = true;
      this.renderCount = 0;
    }
    render() { this.renderCount += 1; }
    async close() { this.rendered = false; }
  }

  globalThis.foundry = { applications: { api: { ApplicationV2: MockAppV2 } } };
  globalThis.Hooks = {
    on: (name, fn) => { const id = ++hookSeq; hooks.set(id, { name, fn }); return id; },
    off: (_name, id) => { hooks.delete(id); }
  };

  try {
    const HubClass = createEliteEngineHubClass();
    const MgrClass = createMinionManagerClass();
    assert.ok(HubClass && MgrClass);

    const tokA = makeActor({ id: "proto1", uuid: "Scene.s1.Token.t1.Actor.proto1", name: "Загонщик A", eliteArchetypes: ["Загонщик"] });
    const tokB = makeActor({ id: "proto1", uuid: "Scene.s1.Token.t2.Actor.proto1", name: "Загонщик B", eliteArchetypes: ["Загонщик"] });
    const linkedMastiff = makeActor({ id: "m1", uuid: "Scene.s1.Token.mA.Actor.protoM", name: "Мастиф A" });
    const randomNpc = makeActor({ id: "npc99", uuid: "Actor.npc99", name: "Случайный NPC" });

    await linkMinion(tokA, { uuid: linkedMastiff.uuid, alias: "Мастиф A", isMastiff: true });

    const hubA = new HubClass(tokA);
    const hubB = new HubClass(tokB);
    assert.notEqual(hubA.id, hubB.id, "unlinked tokens from same prototype must have distinct window IDs");

    const mgrA = new MgrClass(tokA);
    const mgrB = new MgrClass(tokB);
    assert.notEqual(mgrA.id, mgrB.id);

    hubA._ensureHooks();
    mgrA._ensureHooks();

    const fireUpdateActor = (doc) => {
      for (const h of hooks.values()) if (h.name === "updateActor") h.fn(doc);
    };
    fireUpdateActor(randomNpc);
    fireUpdateActor(tokB);
    assert.equal(hubA.renderCount, 0);
    assert.equal(mgrA.renderCount, 0);

    fireUpdateActor(linkedMastiff);
    assert.equal(mgrA.renderCount, 1);
    assert.equal(hubA.renderCount, 0);

    fireUpdateActor(tokA);
    assert.equal(hubA.renderCount, 1);
    assert.equal(mgrA.renderCount, 2);

    let curScroll = { scrollTop: 180 };
    let nextScroll = { scrollTop: 0 };
    const fakeContent = {
      _replaced: false,
      set innerHTML(_v) { this._replaced = true; },
      querySelector(sel) {
        if (sel !== ".wda-scroll") return null;
        return this._replaced ? nextScroll : curScroll;
      }
    };
    hubA._replaceHTML("<div></div>", fakeContent);
    assert.equal(nextScroll.scrollTop, 180);

    fakeContent._replaced = false;
    curScroll = { scrollTop: 245 };
    nextScroll = { scrollTop: 0 };
    mgrA._replaceHTML("<div></div>", fakeContent);
    assert.equal(nextScroll.scrollTop, 245);

    await hubA.close();
    await mgrA.close();
    assert.equal(hooks.size, 0, "closing apps must clean up all registered Hooks");
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.Hooks = prevHooks;
  }
});
