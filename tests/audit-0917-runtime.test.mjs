import test from "node:test";
import assert from "node:assert/strict";
import { tickBridgeEffectsAtTurnStart, consumeBridgeEffect } from "../module/combat/void-bridge-orders.mjs";
import { resetVoidPsychicLimits, tickVoidPsychicAtTurnStart } from "../module/combat/void-psychic-runtime.mjs";
import { markShipWeaponSlowReload, clearShipWeaponSlowReload } from "../module/combat/void-combat.mjs";
import { tickShipFires } from "../module/combat/void-warp-combat.mjs";
import { spendShields } from "../module/combat/void-watch.mjs";
import { applyDrukhariPainOnHit } from "../module/combat/damage/apply-character-post.mjs";
import { runGroupSave, applyGroupSaveFailure } from "../module/apps/group-saves.mjs";

const NS = "warhammer-dbc";
const deletion = Symbol("ForcedDeletion");

// Foundry recursively merges records. A mock that replaces flags wholesale
// would hide every ship regression below.
function merge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (k.startsWith("-=")) delete target[k.slice(2)];
    else if (v === deletion) delete target[k];
    else if (v && typeof v === "object" && !Array.isArray(v)) merge(target[k] ??= {}, v);
    else target[k] = v;
  }
}

class Doc {
  constructor(id, type = "character") {
    this.id = this.name = id;
    this.uuid = "Actor." + id;
    this.type = type;
    this.items = [];
    this.system = { fatigue: { value: 0 }, voidStores: {} };
    this.flags = { [NS]: {} };
    this.writes = [];
  }
  getFlag(ns, k) { return this.flags[ns][k]; }
  async setFlag(ns, k, v) { return this.update({ [`flags.${ns}.${k}`]: v }); }
  async update(patch) {
    this.writes.push(patch);
    for (const [path, value] of Object.entries(patch)) {
      const keys = path.split(".");
      const last = keys.pop();
      merge(keys.reduce((o, k) => o[k] ??= {}, this), { [last]: value });
    }
    return this;
  }
}

for (const v of [13, 14]) test(`Foundry ${v} merge semantics: ship turn, one-shot orders, reload, fires and psychic limits`, async t => {
  const prior = globalThis.foundry;
  t.after(() => { globalThis.foundry = prior; });
  globalThis.foundry = { abstract: { Document: Doc }, data: { operators: v === 14
    ? { ForcedDeletion: { create: () => deletion } } : {} } };
  const ship = new Doc("ship", "ship");
  await tickVoidPsychicAtTurnStart(ship);
  assert.equal(ship.writes.length, 0, "Empty ship turn does not need a flag update");
  const flags = ship.flags[NS];
  flags.bridgeEffects = {
    once: { key: "aim", turnsLeft: 1 }, save: { key: "guard", turnsLeft: 2 },
    spend: { key: "lock", expiresOn: "consumed" }
  };
  flags.fireTurns = { oldFire: 2 };
  flags.voidPsychic = {
    tempVS: 2, usedCombat: { p: 1 }, usedEncounter: { x: 1 },
    active: {
      psychicDeflection: { key: "psychicDeflection", turnsLeft: 1, data: { tempVS: 2 } },
      fog: { key: "fog", turnsLeft: 1 }, other: { key: "other", turnsLeft: 3 }
    }
  };
  await markShipWeaponSlowReload(ship, "a", 1);
  await markShipWeaponSlowReload(ship, "b", 2);
  await clearShipWeaponSlowReload(ship, "a");
  assert.deepEqual(flags.slowReload, { b: 2 });
  const patch = ship.writes.at(-1)[`flags.${NS}.slowReload`];
  if (v === 14) assert.equal(patch.a, deletion);
  else assert.equal(patch["-=a"], null);
  await consumeBridgeEffect(ship, "lock");
  assert.ok(!flags.bridgeEffects.spend);
  await tickBridgeEffectsAtTurnStart(ship);
  assert.deepEqual(Object.keys(flags.bridgeEffects), ["save"]);
  assert.equal(flags.bridgeEffects.save.turnsLeft, 1);
  await spendShields(ship, 1, "hit");
  assert.equal(flags.voidPsychic.active.psychicDeflection.data.tempVS, 1);
  assert.equal((await spendShields(ship, 1, "hit")).repeat, true);
  await spendShields(ship, 1, "hit2");
  assert.ok(!flags.voidPsychic.active.psychicDeflection);
  assert.deepEqual(ship.writes.at(-1)["system.voidStores.shieldReceipts"], ["hit", "hit2"]);
  await tickVoidPsychicAtTurnStart(ship, { resetCombat: true });
  assert.deepEqual(Object.keys(flags.voidPsychic.active), ["other"]);
  assert.deepEqual(flags.voidPsychic.usedCombat, {});
  assert.deepEqual(flags.voidPsychic.usedEncounter, { x: 1 });
  await resetVoidPsychicLimits(ship, { encounter: true });
  assert.deepEqual(flags.voidPsychic.usedEncounter, {});
  await tickShipFires(ship, { postChat: false });
  assert.deepEqual(flags.fireTurns, {});
});

test("Group saves: two linked copies, two synthetic actors and a repeated target", async () => {
  const actor = new Doc("base");
  const token = (id, actorLink) => ({
    documentName: "Token", id, uuid: "Scene.s.Token." + id, actorLink,
    actor: actorLink ? actor : Object.assign(new Doc("base"), { uuid: `Scene.s.Token.${id}.Actor.base`, isToken: true })
  });
  const tokens = [token("a", true), token("b", true), token("c", false), token("d", false)];
  const { total, failed } = await runGroupSave({
    tokens: [...tokens, tokens[2]], actors: [actor], presetKey: "hazard", rollFn: () => 99, postChat: false
  });
  assert.equal(total, 3);
  assert.deepEqual(failed.map(x => x.tokenId), ["a", "c", "d"]);
});

test("Chat, dialog and retry after partial failure: apply a save once per target", async () => {
  const a = new Doc("a"), b = new Doc("b");
  b.isOwner = false;
  const { payload } = await runGroupSave({ actors: [a, b], presetKey: "hazard", postChat: false, rollFn: () => 99 });
  assert.ok(payload.saveId);
  payload.failed = [{ actor: a }, { actor: b }];
  const [first, second] = await Promise.all([applyGroupSaveFailure(payload), applyGroupSaveFailure({ ...payload })]);
  assert.deepEqual(first.applied, ["a"]);
  assert.deepEqual(second.applied, []);
  assert.equal(a.system.fatigue.value, 1);
  b.isOwner = true;
  assert.deepEqual((await applyGroupSaveFailure(payload)).applied, ["b"]);
  assert.equal(b.system.fatigue.value, 1);
  await applyGroupSaveFailure({ ...payload, saveId: "another" });
  assert.equal(a.system.fatigue.value, 2);
  assert.equal(b.system.fatigue.value, 2);
});

test("Pain conductor: separate synthetic targets, cap at the sheet's maximum including zero", async () => {
  const d = new Doc("druk");
  d.system.race = "drukhari";
  d.system.fate = { value: 0, max: 6 };
  const hit = async id => {
    const target = Object.assign(new Doc("base"), { isToken: true, uuid: `Scene.s.Token.${id}.Actor.base` });
    await applyDrukhariPainOnHit(target, d, { pierced: 1, damageData: { painOnHit: 1, painBonus: 1 }, armorNotes: [] });
    return d.system.fate.value;
  };
  assert.deepEqual([await hit("a"), await hit("a"), await hit("b"), await hit("c")], [2, 3, 5, 6]);
  d.system.fate = { value: 0, max: 0 };
  assert.equal(await hit("b"), 0);
});

test("Russian-only daemon traits, fear and exorcism match whole words", async () => {
  const { actorDaemonFeatures } = await import("../module/constants/daemon-automation.mjs");
  const { computeExorcismBonus } = await import("../module/loyalists/corruption.mjs");
  const { extractActorFearRating } = await import("../module/automation/combat/chat-actions/fear.mjs");
  const a = new Doc("daemon");
  a.items = ["Страх (3)", "Фаза", "Нематериальный", "Одержимость"].map(name => ({ name, type: "trait", system: {} }));
  a.items.push({ type: "talent", name: "Экзорцист", system: {} });
  const result = actorDaemonFeatures(a);
  assert.equal(result.fearRating, 3);
  assert.equal(extractActorFearRating(a, 0), 3);
  assert.ok(result.isIncorporeal && result.hasPhase && result.hasPossession);
  assert.equal(computeExorcismBonus(a).exorcistBonus, 10);
  a.items = [{ type: "trait", name: "Страхование (4)", system: {} }, { type: "talent", name: "Экзорцисты" }];
  assert.equal(actorDaemonFeatures(a).fearRating, 0);
  assert.equal(computeExorcismBonus(a).exorcistBonus, 0);
});

test("Loot: veto of item creation and interrupted distribution conserve items and thrones", async t => {
  const prior = globalThis.game;
  t.after(() => { globalThis.game = prior; });
  const a = new Doc("one"), b = new Doc("two"), gm = { id: "gm", isGM: true };
  for (const pc of [a, b]) {
    pc.hasPlayerOwner = true;
    pc.system.wallet = { thrones: 0 };
  }
  let stash = { thrones: 11, items: [{ id: "med", name: "Медпакет", type: "gear", quantity: 2 }] };
  globalThis.game = {
    user: gm, users: { activeGM: gm, contents: [gm] },
    actors: new Map([[a.id, a], [b.id, b]]),
    settings: { get: () => stash, set: async (_ns, _key, data) => { stash = structuredClone(data); } }
  };
  const { requestClaimLootItem, LootAcquisitionApp } = await import("../module/apps/loot-acquisition.mjs");
  const claim = () => requestClaimLootItem({ itemId: "med", actorId: a.id, qty: 1 });
  a.createEmbeddedDocuments = async () => [];
  await assert.rejects(claim(), /не добавлен/);
  assert.equal(stash.items[0].quantity, 2);
  a.createEmbeddedDocuments = async (_type, data) => data;
  assert.equal((await claim()).ok, true);
  assert.equal(stash.items[0].quantity, 1);
  const app = new LootAcquisitionApp();
  app._listCharacters = () => [a, b];
  b.update = async () => null;
  await assert.rejects(app._splitThronesToParty(), /не удалось/i);
  assert.deepEqual([a.system.wallet.thrones, b.system.wallet.thrones, stash.thrones], [5, 0, 6]);
  a.hasPlayerOwner = b.hasPlayerOwner = false;
  await app._splitThronesToParty();
  assert.equal(stash.thrones, 6);
});

test("GM batch conditions preserve longer stuns, clear levels, and skip duplicate actors", async () => {
  const { applyBatchDamageOrCondition } = await import("../module/apps/gm-swarm.mjs");
  const a = new Doc("test");
  a.system.conditions = { stunned: true, stunnedRounds: 4, bleeding: true, bleedingLevel: 3 };
  const apply = (conditionKey, remove = false) => applyBatchDamageOrCondition({
    tokens: [a, a], conditionKey, remove, rounds: 2
  });
  assert.equal((await apply("stunned")).appliedCount, 1);
  assert.equal(a.system.conditions.stunnedRounds, 4);
  await apply("bleeding", true);
  assert.equal(a.system.conditions.bleedingLevel, 0);
  await apply("burning");
  assert.equal(a.system.conditions.burningLevel, 1);
});

test("Warp voyage: cancellation, concurrent replay and crew bonuses", async t => {
  const prior = globalThis.game;
  t.after(() => { globalThis.game = prior; });
  let history = [];
  globalThis.game = {
    user: { isGM: true },
    settings: { get: () => history, set: async (_ns, _key, list) => { history = list; } }
  };
  const { applyWarpVoyageToShip } = await import("../module/apps/warp-voyage.mjs");
  const a = new Doc("ship", "ship");
  a.system.hullIntegrity = { value: 80, max: 90 };
  a.system.crew = { morale: 79, moraleMax: 80, population: 105 };
  a.system.derived = { moraleMaxBonus: 2, cpMax: 115 };
  const report = { id: "v1", shipId: a.id, totals: { hullDelta: -5, moraleDelta: 5, crewDelta: 4 } };
  a.update = async () => null;
  assert.equal((await applyWarpVoyageToShip(report, a)).ok, false);
  assert.ok(!report.appliedToShip);
  delete a.update;
  const attempts = await Promise.all([1, 2].map(() => applyWarpVoyageToShip({ ...report }, a)));
  assert.equal(attempts.filter(x => x.ok).length, 1);
  assert.equal(a.system.hullIntegrity.value, 75);
  assert.equal(a.system.crew.morale, 82);
  assert.equal(a.system.crew.population, 109);
  assert.equal(a.writes.length, 1);
});

test("XP plan: actual price after save, duplicate targets, forbidden ranks, no false purchase on veto", async () => {
  const xp = await import("../module/apps/xp-advisor.mjs");
  const pc = new Doc("pc");
  Object.assign(pc.system, {
    characteristics: { ws: { base: 30, improvement: "none" } },
    skills: { dodge: { rank: "untrained" } }, aptitudes: [],
    experience: { current: 5000 }, paths: [{ key: "damnation", active: true }],
    corruption: { value: 1 }
  });
  const step = { kind: "char", key: "ws", targetStep: "simple" };
  await xp.saveXpPlan(pc, [step, { ...step }, { kind: "skill", key: "dodge", targetStep: "trained", xpCost: 0 }]);
  const preview = xp.evaluateBuildPlan(pc, xp.readXpPlan(pc));
  assert.equal(preview.buyableCount, 2);
  assert.ok(preview.totalCost > 0);
  pc.update = async () => null;
  const cancelled = await xp.purchaseAffordablePlanItems(pc);
  assert.ok(cancelled.blocked);
  assert.equal(cancelled.spentXp, 0);
  assert.equal(xp.readXpPlan(pc).length, 3);
  delete pc.update;
  const result = await xp.purchaseAffordablePlanItems(pc);
  assert.equal(result.spentXp, preview.totalCost);
  assert.equal(result.purchased.length, 2);
  assert.equal(pc.system.corruption.value, 1 + 2 + 3);
  assert.equal(xp.readXpPlan(pc).length, 0);
  const invalid = await xp.purchaseAffordablePlanItems(pc, [{ kind: "skill", key: "dodge", targetStep: "master" }]);
  assert.equal(invalid.purchased.length, 0);
  assert.equal(pc.system.skills.dodge.rank, "trained");
});

test("XP advisor windows distinguish separate unlinked tokens of a single actor", async () => {
  const { XpAdvisorApp } = await import("../module/apps/xp-advisor.mjs");
  const open = token => new XpAdvisorApp({ id: "shared", uuid: `Scene.test.Token.${token}.Actor.shared` });
  assert.notEqual(open("a")._instKey, open("b")._instKey);
  assert.equal(open("a")._instKey, open("a")._instKey);
});

test("Command start-of-turn waits for a connected active GM before reading world settings", async t => {
  const prior = globalThis.game;
  t.after(() => { globalThis.game = prior; });
  const { onCommandTurnStart } = await import("../module/combat/command/turn-hook.mjs");
  const actor = new Doc("leader");
  for (const data of [undefined, {}, { user: { id: "gm" } }, { users: { activeGM: { id: "other" } }, user: { id: "gm" } }]) {
    globalThis.game = data;
    assert.deepEqual(await onCommandTurnStart(actor), []);
  }
});

test("a vetoed shield update consumes neither the hit receipt nor a temporary shield", async t => {
  const ship = new Doc("shield-veto", "ship");
  ship.flags[NS].voidPsychic = { tempVS: 2 };
  t.mock.method(ship, "update", async () => null, { times: 1 });
  const result = await spendShields(ship, 1, "retry");
  assert.equal(result.cancelled, true);
  assert.equal(result.used, 0);
  assert.equal(ship.flags[NS].voidPsychic.tempVS, 2);
  assert.equal(ship.system.voidStores.shieldReceipts, undefined);
  const [first, second] = await Promise.all([spendShields(ship, 1, "retry"), spendShields(ship, 1, "retry")]);
  assert.equal(first.tempUsed, 1);
  assert.equal(second.repeat, true);
  assert.equal(ship.flags[NS].voidPsychic.tempVS, 1);
});
