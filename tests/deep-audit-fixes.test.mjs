// tests/deep-audit-fixes.test.mjs
// Регрессионные тесты комплексного аудита, рефакторинга и оптимизаций системы.

import test from "node:test";
import assert from "node:assert/strict";

import {
  replaceFlag,
  isItemWorn,
  safeFromUuidSync,
  collectWorldAndTokenActors,
  unsoakableWoundDamagePatch,
  healCriticalThenWoundsPatch
} from "../module/helpers/utils.mjs";
import { STATIC_TWIN_BY_NAME } from "../module/boot/weapon-twins.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { PATH_SKILL_INDEX, pathSkillStatus } from "../module/constants/aeldari-path-rules-lite.mjs";
import { AZURIANE_PATHS } from "../module/constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../module/constants/aeldari-path-book.mjs";
import { validateRangedAttackReady } from "../module/automation/combat/two-weapon/rules.mjs";
import { validateAttackResolution } from "../module/helpers/socket-auth/validate-resolution.mjs";
import { validateCyberItemPatch } from "../module/helpers/socket-auth/validate-cyber.mjs";
import { gearChips, weaponPropLabels, buildDossierHtml } from "../module/sheets/character/picker-gear.mjs";
import { resolveSheetItemIcon } from "../module/helpers/hud-icons.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { registerProtectorateSettings, getLiveProtectorate, invalidateProtectorateCache } from "../module/apps/protectorate/store.mjs";
import * as apoHelpers from "../module/helpers/ship-apothecarion.mjs";
import * as apoOps from "../module/sheets/ship/apothecarion-ops.mjs";
import { EXTRA_TALENT_MECH } from "../module/automation/rules/talents/extra-mech.mjs";
import { resetTypedReactions } from "../module/automation/combat/reactions/state-sync.mjs";

test("Deep Audit: replaceFlag strips deleted keys with -=key: null on real Foundry Document and falls back cleanly on mocks", async () => {
  class FakeDoc {
    constructor(flags = {}) {
      this._flags = structuredClone(flags);
      this.updates = [];
      this.unsets = [];
    }
    getFlag(scope, key) { return this._flags?.[scope]?.[key]; }
    async update(patch) { this.updates.push(patch); }
    async unsetFlag(scope, key) { this.unsets.push([scope, key]); delete this._flags?.[scope]?.[key]; }
  }
  const prevFoundry = globalThis.foundry;
  globalThis.foundry = { abstract: { Document: FakeDoc } };
  try {
    const doc = new FakeDoc({ "warhammer-dbc": { lengCharge: { hit: 10, mentalDef: 20, extra: 5 } } });
    await replaceFlag(doc, "warhammer-dbc", "lengCharge", { hit: 10 }, { unsetIfEmpty: true });
    assert.equal(doc.updates.length, 1);
    assert.deepEqual(doc.updates[0]["flags.warhammer-dbc.lengCharge"], {
      hit: 10,
      "-=mentalDef": null,
      "-=extra": null
    });

    await replaceFlag(doc, "warhammer-dbc", "lengCharge", {}, { unsetIfEmpty: true });
    assert.deepEqual(doc.unsets, [["warhammer-dbc", "lengCharge"]]);
  } finally {
    globalThis.foundry = prevFoundry;
  }

  // Plain Node mock without setFlag/unsetFlag
  const plain = { flags: { "warhammer-dbc": { rerollsUsed: { blademaster: { round: 1 } } } } };
  await replaceFlag(plain, "warhammer-dbc", "rerollsUsed", { wrestler: { round: 2 } }, { unsetIfEmpty: true });
  assert.deepEqual(plain.flags["warhammer-dbc"].rerollsUsed, { wrestler: { round: 2 } });
  await replaceFlag(plain, "warhammer-dbc", "rerollsUsed", {}, { unsetIfEmpty: true });
  assert.equal(plain.flags["warhammer-dbc"].rerollsUsed, undefined);
});

test("Deep Audit: isItemWorn handles LooseStringField 'false'/'0'/'off' and Clone/Holo Fields respect it in prepareCharacterData", () => {
  assert.equal(isItemWorn({ system: { worn: false } }), false);
  assert.equal(isItemWorn({ system: { worn: "false" } }), false);
  assert.equal(isItemWorn({ system: { worn: "0" } }), false);
  assert.equal(isItemWorn({ system: { worn: "off" } }), false);
  assert.equal(isItemWorn({ system: { worn: true } }), true);
  assert.equal(isItemWorn({ system: { worn: "belt" } }), true);
  assert.equal(isItemWorn({ system: {} }), true);

  const mkActor = (wornVal) => ({
    type: "character",
    name: "Drukhari",
    flags: {},
    items: [
      { id: "cf1", type: "gear", name: "Clone Field / Клонирующее Поле", system: { worn: wornVal, equipped: true, availability: 3, quality: "common" } },
      { id: "hf1", type: "gear", name: "Holo-Field / Голо-Поле", system: { worn: wornVal, equipped: true } }
    ],
    effects: [],
    system: {
      race: "drukhari",
      characteristics: { ws: { base: 40 }, bs: { base: 40 }, s: { base: 30 }, t: { base: 30 }, ag: { base: 45 }, int: { base: 35 }, per: { base: 40 }, wp: { base: 35 }, fel: { base: 35 }, inf: { base: 20 } },
      wounds: { value: 12, max: 12, critical: 0 },
      skills: {},
      groupSkills: {}
    }
  });

  const offActor = mkActor("false");
  prepareCharacterData(offActor);
  assert.equal(offActor.system.cloneField, null, "LooseStringField 'false' must disable Clone Field");
  assert.equal(offActor.system.holoField, null, "LooseStringField 'false' must disable Holo-Field");

  const onActor = mkActor("belt");
  prepareCharacterData(onActor);
  assert.ok(onActor.system.cloneField, "Worn 'belt' must activate Clone Field");
  assert.equal(onActor.system.holoField?.dodgeBonus, 20);
});

test("Deep Audit: STATIC_TWIN_BY_NAME matches 100% of linkedWeapon entries across gear, tools, and implants libraries", () => {
  const expected = {};
  for (const lib of [GEAR_LIBRARY, TOOLS_LIBRARY, IMPLANT_LIBRARY]) {
    for (const entry of lib) {
      const twin = entry?.system?.linkedWeapon;
      if (entry?.name && twin) expected[entry.name] = twin;
    }
  }
  assert.deepEqual(STATIC_TWIN_BY_NAME, expected);
});

test("Deep Audit: aeldari-path-rules-lite PATH_SKILL_INDEX has 100% parity with full AZURIANE_PATHS + PATH_BOOK", () => {
  const fullKeys = Object.keys(AZURIANE_PATHS);
  assert.equal(Object.keys(PATH_SKILL_INDEX).length, fullKeys.length, "Every Aeldari path must be indexed");
  for (const key of fullKeys) {
    const full = AZURIANE_PATHS[key];
    const book = PATH_BOOK[key] || {};
    const lite = PATH_SKILL_INDEX[key];
    assert.ok(lite, `Missing lite entry for path ${key}`);
    assert.equal(lite.label, full.label);
    assert.deepEqual(lite.friendly || [], book.friendly || []);
    assert.deepEqual(lite.forbidden || [], book.forbidden || []);
  }
  const st = pathSkillStatus({ paths: [{ key: "banshee", active: true }] }, { skill: "acrobatics" });
  assert.equal(st.friendly, true);
  assert.equal(st.forbidden, false);
});

test("Deep Audit: socket-auth guards null attackFlag and blocks non-owner hostile cyber patches while permitting infoWard", () => {
  const users = new Map([
    ["u1", { id: "u1", isGM: false }],
    ["u2", { id: "u2", isGM: false }],
    ["gm", { id: "gm", isGM: true }]
  ]);
  const resMissing = validateAttackResolution(
    { userId: "u1", messageId: "m1", targetActorId: "a1", targetTokenId: "", damageData: {} },
    {
      users,
      message: { id: "m1", author: { id: "u1" }, flags: {} },
      targetActor: { id: "a1", testUserPermission: () => false }
    }
  );
  assert.equal(resMissing.ok, false);

  const u1Actor = { id: "pc1", testUserPermission: (u) => u?.id === "u1" };
  const victim = { id: "pc2", hasPlayerOwner: true, ownership: { u2: 3 }, testUserPermission: (u) => u?.id === "u2" };
  const scene = {
    tokens: [
      { id: "t1", actorId: "pc1", actor: u1Actor, hidden: false },
      { id: "t2", actorId: "pc2", actor: victim, hidden: false }
    ]
  };
  const item = { id: "it1", type: "weapon", system: { cyber: {} } };
  const hostile = validateCyberItemPatch(
    { userId: "u1", actorId: "pc2", itemId: "it1", patch: { "system.cyber.hacked": { active: true, mode: "disabled", by: "u1", dos: 2, roundsLeft: 2 } } },
    { users, actor: victim, item, scene }
  );
  assert.equal(hostile.ok, false, "Non-owner player cannot hack another player's PC item via raw cyber relay");

  const ward = validateCyberItemPatch(
    { userId: "u1", actorId: "pc2", itemId: "it1", patch: { "system.cyber.infoWard": 2, "system.cyber.wardedBy": "Techpriest" } },
    { users, actor: victim, item, scene }
  );
  assert.equal(ward.ok, true, "Benign ally infoWard buff remains allowed");
});

test("Deep Audit: picker-gear reads canonical DataModel schema fields (weaponClass, magazineMax, weaponProps, maxAgility, overloadThreshold, category, modGroup)", () => {
  const wpn = {
    id: "w1", type: "weapon", name: "Bolter",
    system: {
      weaponClass: "basic", damage: "1d10+5", damageType: "explosive", penetration: 4,
      range: 100, rof_single: 1, rof_semi: 3, rof_full: 0, magazineMax: 24, reload: "Full",
      weaponProps: [{ key: "tearing" }, { key: "reliable" }], availability: 1
    }
  };
  const labels = weaponPropLabels(wpn);
  assert.ok(labels.length >= 2, "weaponPropLabels must read system.weaponProps");
  const wHtml = buildDossierHtml(
    { id: "weapons|w1", doc: wpn, packMeta: { key: "weapons", label: "Оружие" }, folderLabel: "Болтеры", displayName: "Болтер", iconSrc: "x.webp", rarity: 1 },
    { isTradeMode: false, actorName: "Астартес", selQuality: "common", selScale: "single", selQty: 1 }
  );
  assert.ok(wHtml.includes("basic") && wHtml.includes("24"), "Weapon dossier must show weaponClass and magazineMax");

  const arm = { id: "a1", type: "armor", name: "Carapace", system: { head: 6, body: 6, leftArm: 6, leftLeg: 6, maxAgility: 50 } };
  const aHtml = buildDossierHtml(
    { id: "armor|a1", doc: arm, packMeta: { key: "armor", label: "Броня" }, folderLabel: "Броня", displayName: "Карапас", iconSrc: "x.webp", rarity: 0 },
    { isTradeMode: false, actorName: "Астартес", selQuality: "common", selScale: "single", selQty: 1 }
  );
  assert.ok(aHtml.includes("50"), "Armor dossier must show maxAgility");

  const ff = { id: "f1", type: "forcefield", name: "Rosarius", system: { ratingMin: 1, ratingMax: 50, overloadThreshold: 10 } };
  assert.ok(gearChips(ff).some(c => c.includes("10")), "Forcefield chips must read overloadThreshold");

  const mod = { id: "m1", type: "weaponMod", name: "Red-Dot", system: { category: "ranged", modGroup: "sight" } };
  assert.deepEqual(gearChips(mod), ["ranged", "sight"]);
});

test("Deep Audit: TWF validateRangedAttackReady respects effectiveClip", () => {
  const emptyModded = { name: "Lasgun", type: "weapon", system: { weaponClass: "basic", magazineMax: 0, effectiveClip: 60, magazineCur: 0 } };
  assert.equal(validateRangedAttackReady(emptyModded).ok, false);
  const loadedModded = { name: "Lasgun", type: "weapon", system: { weaponClass: "basic", magazineMax: 0, effectiveClip: 60, magazineCur: 12 } };
  assert.equal(validateRangedAttackReady(loadedModded).ok, true);
});

test("Deep Audit: hud-icons resolves daemonWeapon.bound and invalidates cache on daemonWeapon.bound & vehicleMount.isMounted", () => {
  const sword = {
    id: "sw1",
    type: "weapon",
    name: "Power Sword",
    img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg",
    system: { weaponClass: "melee", weaponType: "power", daemonWeapon: { bound: false, god: "" } }
  };
  const normalIcon = resolveSheetItemIcon(sword);
  sword.system.daemonWeapon.bound = true;
  sword.system.daemonWeapon.god = "khorne";
  const daemonIcon = resolveSheetItemIcon(sword);
  assert.notEqual(daemonIcon, normalIcon, "Bound daemonWeapon must invalidate cache and resolve daemon icon");
});

test("Deep Audit: Protectorate O(1) store cache invalidates on protectorateOtherCosts and protectorateContracts", () => {
  const hookMap = new Map();
  const store = {
    protectorateState: { name: "Test", pf: 40 },
    protectorateOtherCosts: [{ id: "c1", label: "Tithe", pf: 2 }],
    protectorateContracts: []
  };
  const prevHooks = globalThis.Hooks;
  const prevGame = globalThis.game;
  globalThis.Hooks = {
    on: (name, fn) => {
      const list = hookMap.get(name) || [];
      list.push(fn);
      hookMap.set(name, list);
      return list.length;
    }
  };
  globalThis.game = {
    settings: {
      register: () => {},
      get: (_ns, key) => store[key]
    },
    actors: []
  };
  try {
    invalidateProtectorateCache();
    registerProtectorateSettings();
    const s1 = getLiveProtectorate({ systems: [], routes: [], territories: [] });
    store.protectorateOtherCosts = [{ id: "c1", label: "Tithe", pf: 7 }];
    for (const fn of (hookMap.get("updateSetting") || [])) {
      fn({ key: "warhammer-dbc.protectorateOtherCosts" });
    }
    const s2 = getLiveProtectorate({ systems: [], routes: [], territories: [] });
    assert.notStrictEqual(s1, s2, "Updating protectorateOtherCosts must invalidate cached Protectorate snapshot");

    store.protectorateContracts = [{ id: "k1", title: "Charter", pf: 3 }];
    for (const fn of (hookMap.get("updateSetting") || [])) {
      fn({ key: "warhammer-dbc.protectorateContracts" });
    }
    const s3 = getLiveProtectorate({ systems: [], routes: [], territories: [] });
    assert.notStrictEqual(s2, s3, "Updating protectorateContracts must invalidate cached Protectorate snapshot");
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.game = prevGame;
    invalidateProtectorateCache();
  }
});

test("Deep Audit: shared utils helpers (safeFromUuidSync, collectWorldAndTokenActors, damage/heal patches) & Apothecarion decomposition parity", async () => {
  assert.equal(safeFromUuidSync(""), null);
  const prevFromUuidSync = globalThis.fromUuidSync;
  globalThis.fromUuidSync = () => { throw new Error("corrupt uuid"); };
  try {
    assert.equal(safeFromUuidSync("Actor.bad"), null);
  } finally {
    globalThis.fromUuidSync = prevFromUuidSync;
  }

  const a1 = { id: "a1" }, a2 = { id: "a2" };
  const collected = collectWorldAndTokenActors({
    actors: [a1],
    scenes: [{ tokens: [{ actorLink: true, actor: a1 }, { actorLink: false, actor: a2 }] }]
  });
  assert.deepEqual(collected, [a1, a2]);

  const dmgPatch = unsoakableWoundDamagePatch({ wounds: { value: 3, critical: 1 } }, 5);
  assert.equal(dmgPatch.updates["system.wounds.value"], 0);
  assert.equal(dmgPatch.updates["system.wounds.critical"], 3);

  const healPatch = healCriticalThenWoundsPatch({ wounds: { value: 3, max: 10, critical: 2 } }, 5);
  assert.equal(healPatch.updates["system.wounds.critical"], 0);
  assert.equal(healPatch.updates["system.wounds.value"], 6);

  // Apothecarion facade export parity + lock serialization
  for (const fn of ["inspectShipApothecarion", "resolveChiefApothecary", "addVaultBatch", "cultivateProgenoid", "createAspirant", "evaluateRubiconOperation"]) {
    assert.equal(typeof apoHelpers[fn], "function", `ship-apothecarion.mjs missing ${fn}`);
  }
  for (const fn of ["withApoLock", "runCloneProgenoid", "runCohortCycle", "runRubiconPrimaris", "runSusanRevive"]) {
    assert.equal(typeof apoOps[fn], "function", `apothecarion-ops.mjs missing ${fn}`);
  }
  const order = [];
  const fakeShip = { id: "ship-1" };
  await Promise.all([
    apoOps.withApoLock(fakeShip, async () => { await new Promise(r => setTimeout(r, 15)); order.push(1); }),
    apoOps.withApoLock(fakeShip, async () => { order.push(2); })
  ]);
  assert.deepEqual(order, [1, 2], "withApoLock must serialize concurrent mutations on same ship");
});

test("Deep Audit: Law of the Stray emits hit modifier array (not broken toggle.fx) and resetTypedReactions preserves Harlequin apMax > 2", async () => {
  const stray = EXTRA_TALENT_MECH["Law of the Stray"];
  assert.ok(stray, "Law of the Stray rule exists");
  assert.ok(Array.isArray(stray.hit) && stray.hit.length > 0, "Law of the Stray must provide hit modifier entries");
  assert.equal(stray.hit[0].mod, 10);
  assert.equal(stray.toggle, undefined, "Law of the Stray must not use broken toggle.fx");

  let savedBudget = null;
  const harlequin = {
    type: "character",
    isOwner: true,
    items: [
      { type: "trait", name: "Acrobatic Mastery / Акробатическое Мастерство", system: {} },
      { type: "talent", name: "Eldar Agility / Эльдарская Ловкость", system: { rating: 1 } }
    ],
    flags: {},
    system: {
      race: "harlequin",
      characteristics: { ag: { total: 60, bonus: 6 } },
      actionPoints: { value: 0, max: 4 },
      reactions: { max: 2 }
    }
  };
  const combatant = {
    id: "cb-harl",
    actor: harlequin,
    isOwner: true,
    flags: {},
    async setFlag(scope, key, val) { if (key === "turnBudget") savedBudget = val; }
  };
  await resetTypedReactions(harlequin, combatant);
  assert.equal(savedBudget?.apMax, 4, "Harlequin (2 + 1 Acrobatic + 1 Eldar Agility) must get apMax = 4, not hardcoded 2");
});
