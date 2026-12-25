// tests/mega-audit-fixes-3.test.mjs
// Regression tests for Mega-Audit Engineer 3 fixes across sheets, hooks, loyalist engines,
// faith/drugs, navigator powers, rituals, active-buffs, and surgeon.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { registerLoyalistMechanics, loyalFearMods } from "../module/loyalists/boot.mjs";
import { miracleHook } from "../module/loyalists/saint.mjs";
import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS } from "../module/constants/talent-mechanics.mjs";
import { computePsyManifestPlan } from "../module/sheets/character/psy-rules.mjs";
import { executePsychotest } from "../module/sheets/character/psy-execute.mjs";
import {
  applyEngineAblative,
  applyEngineActiveEffect,
  runEngineOpposedCheck,
  WAVE5_ACTION_HANDLERS
} from "../module/loyalists/actions/wave5-actions.mjs";
import { WAVE5_ENGINE_SPEND_UPGRADES } from "../module/constants/loyalist-elites-wave5.mjs";
import { navigatorFatigue, findNavigatorPowerSpec } from "../module/helpers/navigator.mjs";
import {
  applyRitualAversion,
  applyRitualAversionFromDataset,
  buildCircleActiveEffectData,
  buildCurseActiveEffectData
} from "../module/combat/ritual-manifestation.mjs";
import { resolveRitualFailure } from "../module/apps/veil/rituals.mjs";
import { PowerMixin } from "../module/sheets/character/powers.mjs";
import { executeTechActivation } from "../module/sheets/character/tech-execute.mjs";
import { DrugMixin } from "../module/sheets/character/drugs.mjs";
import { applyActiveBuffsContext, describeActiveEffect } from "../module/sheets/helpers/active-buffs.mjs";
import { bindActiveBuffs } from "../module/sheets/character/listeners/active-buffs.mjs";
import { bindChatAbilityHandlers } from "../module/hooks/chat-abilities.mjs";
import { bindWeaponPropEffectHandlers } from "../module/hooks/weapon-prop-effects.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NS = "warhammer-dbc";

function makeItems(list = []) {
  const arr = list.map((it, idx) => {
    const itemFlags = structuredClone(it.flags || {});
    const item = {
      id: it.id || `it-${idx + 1}`,
      _id: it.id || `it-${idx + 1}`,
      system: {},
      ...structuredClone(it),
      flags: itemFlags,
      getFlag(ns, k) { return itemFlags?.[ns]?.[k]; },
      async setFlag(ns, k, v) { itemFlags[ns] ??= {}; itemFlags[ns][k] = v; },
      async unsetFlag(ns, k) { if (itemFlags?.[ns]) delete itemFlags[ns][k]; },
      async update(patch) {
        for (const [dp, v] of Object.entries(patch || {})) {
          const parts = dp.split(".");
          let cur = item;
          for (let i = 0; i < parts.length - 1; i++) {
            cur[parts[i]] = (cur[parts[i]] && typeof cur[parts[i]] === "object") ? cur[parts[i]] : {};
            cur = cur[parts[i]];
          }
          const leaf = parts[parts.length - 1];
          if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
          else cur[leaf] = structuredClone(v);
        }
        return item;
      },
      toObject() {
        return { _id: item.id, name: item.name, type: item.type, img: item.img || "", system: structuredClone(item.system), flags: structuredClone(item.flags) };
      }
    };
    return item;
  });
  arr.get = (id) => arr.find(i => i.id === id || i._id === id) || null;
  arr.contents = arr;
  return arr;
}

function makeActor({
  id = "a1",
  name = "Боец",
  type = "character",
  items = [],
  effects = [],
  flags = {},
  system = {}
} = {}) {
  const flagStore = { [NS]: structuredClone(flags) };
  const effectList = effects.map((e, i) => ({
    id: e.id || `ef-${i + 1}`,
    ...structuredClone(e),
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  }));
  const itemList = makeItems(items);
  const updateCalls = [];
  const toggleStatusCalls = [];

  const actor = {
    id,
    _id: id,
    uuid: `Actor.${id}`,
    name,
    type,
    isOwner: true,
    items: itemList,
    effects: effectList,
    flags: flagStore,
    updateCalls,
    toggleStatusCalls,
    system: structuredClone({
      alignment: "loyalist",
      race: "human",
      hasTrueFaith: true,
      possessed: false,
      sainthood: 0,
      saintMiracles: 0,
      faithPoints: { value: 3, max: 3 },
      fate: { value: 2, max: 3 },
      corruption: { value: 0 },
      insanity: { value: 0 },
      wounds: { value: 14, max: 16, critical: 0 },
      fatigue: { value: 0, max: 8 },
      cognition: { value: 6, max: 8 },
      energy: { value: 6, max: 8, maxTotal: 8 },
      experience: { spent: 7000 },
      conditions: { nullField: false },
      psyker: { rating: 4, currentRating: 4, class: "bound", sustain: 0 },
      absorption: { head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, toughnessBonus: 4, armorOnly: { body: 4 } },
      characteristics: {
        ws:  { base: 45, total: 45, bonus: 4 },
        bs:  { base: 45, total: 45, bonus: 4 },
        s:   { base: 45, total: 45, bonus: 4 },
        t:   { base: 45, total: 45, bonus: 4 },
        ag:  { base: 40, total: 40, bonus: 4 },
        int: { base: 50, total: 50, bonus: 5 },
        per: { base: 50, total: 50, bonus: 5 },
        wp:  { base: 55, total: 55, bonus: 5 },
        fel: { base: 45, total: 45, bonus: 4 },
        inf: { base: 60, total: 60, bonus: 6 }
      },
      skills: {
        awareness: { total: 55, rank: "trained" },
        athletics: { total: 50, rank: "trained" },
        charm: { total: 50, rank: "trained" },
        command: { total: 55, rank: "trained" },
        dodge: { total: 45, rank: "trained" },
        logic: { total: 60, rank: "veteran" },
        medicae: { total: 50, rank: "trained" },
        survival: { total: 50, rank: "trained" },
        techUse: { total: 60, rank: "veteran" }
      },
      groupSkills: {
        commonLore: [{ specialty: "Imperial Creed", rank: "trained", total: 55, char: "fel" }],
        scholasticLore: [{ specialty: "Occult", rank: "veteran", total: 70, char: "int" }]
      },
      imperialFaith: { traditionKey: "", patronSaint: "" },
      ...system
    }),
    getFlag(ns, key) { return flagStore?.[ns]?.[key]; },
    async setFlag(ns, key, val) { flagStore[ns] ??= {}; flagStore[ns][key] = structuredClone(val); },
    async unsetFlag(ns, key) { if (flagStore?.[ns]) delete flagStore[ns][key]; },
    async toggleStatusEffect(statusId, opts) { toggleStatusCalls.push({ statusId, opts }); },
    async update(patch) {
      updateCalls.push(structuredClone(patch));
      for (const [dotPath, val] of Object.entries(patch || {})) {
        const parts = dotPath.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] = (cur[parts[i]] && typeof cur[parts[i]] === "object") ? cur[parts[i]] : {};
          cur = cur[parts[i]];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = structuredClone(val);
      }
      return actor;
    },
    async createEmbeddedDocuments(docType, docs) {
      if (docType === "ActiveEffect") {
        const created = docs.map((d, idx) => {
          const obj = { id: `ae-${effectList.length + idx + 1}`, ...structuredClone(d), getFlag(ns, k) { return this.flags?.[ns]?.[k]; } };
          effectList.push(obj);
          return obj;
        });
        return created;
      }
      if (docType === "Item") {
        const created = makeItems(docs.map((d, idx) => ({ id: d._id || `item-new-${itemList.length + idx + 1}`, ...d })));
        itemList.push(...created);
        return created;
      }
      return [];
    },
    async updateEmbeddedDocuments(docType, updates) {
      if (docType === "Item") {
        for (const u of updates) {
          const it = itemList.get(u._id);
          if (it) {
            const { _id, ...rest } = u;
            await it.update(rest);
          }
        }
      }
      return updates;
    },
    async deleteEmbeddedDocuments(docType, ids) {
      const rm = new Set(ids);
      if (docType === "ActiveEffect") {
        for (let i = effectList.length - 1; i >= 0; i--) {
          if (rm.has(effectList[i].id)) effectList.splice(i, 1);
        }
      } else if (docType === "Item") {
        for (let i = itemList.length - 1; i >= 0; i--) {
          if (rm.has(itemList[i].id)) itemList.splice(i, 1);
        }
      }
      return ids;
    }
  };
  return actor;
}

function makeFakeButton(dataset = {}) {
  const listeners = new Map();
  return {
    dataset: { ...dataset },
    disabled: false,
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    async click() {
      for (const fn of (listeners.get("click") || [])) {
        await fn({ preventDefault() {}, stopPropagation() {}, currentTarget: this });
      }
    }
  };
}

function makeFakeHtml(selectorMap) {
  return {
    dataset: {},
    querySelectorAll(sel) {
      return selectorMap[sel] || [];
    }
  };
}

async function withFoundry({ rolls = [15], targets = [], controlled = [], actors = [], isGM = true, scene = null } = {}, fn) {
  const prev = {
    Roll: globalThis.Roll,
    ChatMessage: globalThis.ChatMessage,
    CONFIG: globalThis.CONFIG,
    game: globalThis.game,
    canvas: globalThis.canvas,
    ui: globalThis.ui,
    foundry: globalThis.foundry,
    fromUuid: globalThis.fromUuid,
    fromUuidSync: globalThis.fromUuidSync
  };
  const messages = [];
  const warnings = [];
  const infos = [];
  const rolledFormulas = [];
  let rIdx = 0;

  const sceneObj = scene || {
    id: "scene-1",
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = structuredClone(v); },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] ??= {}; cur = cur[parts[i]]; }
        cur[parts[parts.length - 1]] = structuredClone(v);
      }
    }
  };

  const allActors = [...actors];
  allActors.get = (id) => allActors.find(a => a.id === id) || null;
  allActors.find = Array.prototype.find.bind(allActors);

  const byUuid = new Map();
  for (const a of allActors) byUuid.set(a.uuid, a);
  for (const t of [...targets, ...controlled]) {
    if (t?.actor) {
      byUuid.set(t.actor.uuid, t.actor);
      if (t.document?.uuid) byUuid.set(t.document.uuid, t.document);
    }
  }

  globalThis.Roll = class StubRoll {
    constructor(formula) {
      this.formula = formula;
      rolledFormulas.push(formula);
      this.total = rolls[Math.min(rIdx, rolls.length - 1)];
      this.terms = [{ faces: 10, results: [{ active: true, result: this.total }] }];
    }
    static validate() { return true; }
    async evaluate() {
      this.total = rolls[Math.min(rIdx, rolls.length - 1)];
      rIdx++;
      return this;
    }
    async render() { return `<div>${this.formula}=${this.total}</div>`; }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ actor: actor?.id || "", alias: actor?.name || "Sys" }),
    create: async (data) => { messages.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m), info: (m) => infos.push(m), error: (m) => warnings.push(m) } };
  globalThis.canvas = { scene: sceneObj, tokens: { placeables: [...targets, ...controlled], controlled } };
  globalThis.game = {
    user: { id: isGM ? "gm" : "u1", isGM, targets: new Set(targets), character: controlled[0]?.actor || null },
    actors: allActors,
    scenes: { current: sceneObj },
    combat: { id: "c1", started: true, round: 2, turn: 0 },
    settings: { get: () => "publicroll" }
  };
  globalThis.foundry = {
    utils: { deepClone: (x) => structuredClone(x) },
    applications: {
      api: {
        DialogV2: {
          confirm: async () => true,
          wait: async () => "fel"
        }
      }
    }
  };
  globalThis.fromUuid = async (u) => byUuid.get(u) || null;
  globalThis.fromUuidSync = (u) => byUuid.get(u) || null;

  try {
    return await fn({ messages, warnings, infos, rolledFormulas, sceneObj });
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  }
}

// ── 1. Faith Prayer deduplication in loyalists/boot.mjs ──────────────────────

test("1. boot.mjs skips duplicate activePrayer injection when an active faithPrayer AE exists, keeps legacy fallback otherwise", () => {
  registerLoyalistMechanics();
  const prayerItem = { id: "pr-1", type: "talent", name: "Гимн Крестового Похода" };
  const cmdPrayerItem = { id: "pr-2", type: "talent", name: "Слово Пастыря" };

  // Legacy fallback (no AE): injects fear + attack + test mods
  const legacyActor = makeActor({
    items: [prayerItem, cmdPrayerItem],
    flags: { activePrayer: { id: "pr-1", rounds: 3, allies: 2 } }
  });
  assert.ok(loyalFearMods(legacyActor).some(m => m.label.includes("Гимн Крестового Похода")), "legacy fear mod injected");
  const atkResLegacy = { hit: [], toggles: [] };
  for (const fn of ATTACK_CTX_PROVIDERS) fn(legacyActor, null, { isMelee: true }, atkResLegacy);
  assert.ok(atkResLegacy.hit.some(h => h.key === "loy-pr-melee"), "legacy melee prayer mod injected");

  legacyActor.flags[NS].activePrayer = { id: "pr-2", rounds: 3, allies: 2 };
  const testModsLegacy = TEST_MOD_PROVIDERS.flatMap(fn => fn(legacyActor, { skillKey: "command", charKey: "fel" }) || []);
  assert.ok(testModsLegacy.some(m => m.key === "loy-pr-cmd"), "legacy command prayer mod injected");

  // With active faithPrayer AE: skips duplicate injection in fear, tests, AND attacks!
  const aeActor = makeActor({
    items: [prayerItem, cmdPrayerItem],
    flags: { activePrayer: { id: "pr-1", rounds: 3, allies: 2 } },
    effects: [{ id: "ef-pr", disabled: false, flags: { [NS]: { faithPrayer: { key: "hymnOfCrusade" } } } }]
  });
  assert.equal(loyalFearMods(aeActor).filter(m => m.label.includes("Молитва")).length, 0, "no duplicate fear mod when AE active");
  const atkResAe = { hit: [], toggles: [] };
  for (const fn of ATTACK_CTX_PROVIDERS) fn(aeActor, null, { isMelee: true }, atkResAe);
  assert.equal(atkResAe.hit.filter(h => h.key.startsWith("loy-pr-")).length, 0, "no duplicate attack mod when AE active");

  aeActor.flags[NS].activePrayer = { id: "pr-2", rounds: 3, allies: 2 };
  const testModsAe = TEST_MOD_PROVIDERS.flatMap(fn => fn(aeActor, { skillKey: "command", charKey: "fel" }) || []);
  assert.equal(testModsAe.filter(m => m.key.startsWith("loy-pr-")).length, 0, "no duplicate test mod when AE active");

  // Disabled AE falls back to legacy
  aeActor.effects[0].disabled = true;
  const testModsDisabled = TEST_MOD_PROVIDERS.flatMap(fn => fn(aeActor, { skillKey: "command", charKey: "fel" }) || []);
  assert.ok(testModsDisabled.some(m => m.key === "loy-pr-cmd"), "disabled AE restores legacy fallback");
});

// ── 2. Saint miracleHook synchronous flagUpdates & atomic merge in powers.mjs ─

test("2. saint.mjs miracleHook returns synchronous flagUpdates without unawaited actor.update, merged atomically in _activateFaithMiracle", async () => {
  await withFoundry({ rolls: [10] }, async () => {
    const saint = makeActor({
      id: "st1",
      name: "Святая Целестина",
      system: { sainthood: 3, corruption: { value: 0 } }
    });
    const mirItem = { id: "m1", type: "talent", name: "Light Of The Emperor / Свет Императора", system: { specialization: "Чудо Веры", tier: 1 } };

    // Default commit: false -> NO unawaited actor.update
    const hookRes = miracleHook(saint, mirItem);
    assert.equal(hookRes.free, true);
    assert.equal(hookRes.freeSource, "miracleWorker");
    assert.deepEqual(hookRes.flagUpdates[`flags.${NS}.saintFreeMiracles`], ["m1"]);
    assert.equal(hookRes.flagUpdates[`flags.${NS}.freeMiracleScene`], "scene-1");
    assert.equal(saint.updateCalls.length, 0, "must not fire unawaited actor.update when commit=false");

    // Atomic merge inside _activateFaithMiracle -> single update containing all flags
    const sheet = Object.assign(Object.create(PowerMixin.prototype), {
      actor: saint,
      _getFatiguePenalty: () => 0
    });
    await sheet._activateFaithMiracle(mirItem);
    assert.equal(saint.updateCalls.length, 1, "exactly ONE atomic actor.update call");
    assert.deepEqual(saint.getFlag(NS, "saintFreeMiracles"), ["m1"]);
    assert.equal(saint.getFlag(NS, "freeMiracleScene"), "scene-1");
    assert.equal(saint.system.saintMiracles, 1);

    // Optional { commit: true } remains backward compatible
    const sister = makeActor({
      id: "sis2",
      items: [{ type: "talent", name: "Act of Faith / Акт Веры" }]
    });
    const actRes = miracleHook(sister, mirItem, { commit: true });
    assert.equal(actRes.free, true);
    assert.equal(actRes.freeSource, "actOfFaith");
    await new Promise(r => setTimeout(r, 10));
    assert.equal(sister.getFlag(NS, "actOfFaithUsed"), true);
  });
});

// ── 3. Grey Knight Aegis sign check & Frenzy block in psy-execute ────────────

test("3. psy-rules.mjs applies negative Grey Knight Aegis penalty; psy-execute.mjs blocks casting on conditions.frenzied", async () => {
  const caster = makeActor({
    id: "psy1",
    system: { psyker: { rating: 4, currentRating: 4, class: "bound", sustain: 0 }, characteristics: { wp: { total: 50, bonus: 5 } } }
  });
  const gkTarget = makeActor({
    id: "gk1",
    name: "Серый Рыцарь",
    system: { archetype: "Серый Рыцарь" },
    items: [{ type: "trait", name: "Эгида / The Aegis" }]
  });
  const power = { id: "p1", name: "Кара", system: { testChar: "wp", testMod: 0, prRequired: 1, discipline: "telekinesis" } };

  const plan = computePsyManifestPlan(caster, power, { mode: "normal", targetActor: gkTarget }, { getFatiguePenalty: () => 0 });
  assert.ok(plan.aegisPenalty < 0, `Expected negative aegisPenalty, got ${plan.aegisPenalty}`);
  const planNoTarget = computePsyManifestPlan(caster, power, { mode: "normal" }, { getFatiguePenalty: () => 0 });
  assert.equal(plan.threshold, planNoTarget.threshold + plan.aegisPenalty);

  // psy-execute.mjs checks conditions.frenzied (not just conditions.frenzy)
  const frenziedPsyker = makeActor({
    id: "psy2",
    system: {
      conditions: { frenzied: true },
      psyker: { rating: 4, currentRating: 4, class: "bound", sustain: 0 }
    },
    items: [
      { id: "wpn-staff", type: "weapon", name: "Психофокус-посох", system: { equipped: true } },
      { id: "wm-safe", type: "weaponMod", name: "Матрица Безопасного Пути / Matrix of the Safe Path", system: { installedOn: "wpn-staff" } }
    ]
  });
  await withFoundry({ rolls: [20] }, async ({ warnings, messages }) => {
    const sheet = { actor: frenziedPsyker, _getFatiguePenalty: () => 0 };
    await executePsychotest(sheet, power, { mode: "safe" });
    assert.ok(warnings.some(w => /Ярост/i.test(w)), "Safe Path Matrix must block cast when conditions.frenzied is true");
    assert.equal(messages.length, 0);
  });
});

// ── 4. Wave 5 Actions: ablative flag only, group replace, no button on fail, cycling, weaponBuff norm ─

test("4. wave5-actions & loyalist-elites-wave5: clean ablative flag, groupKey replacement, fail-gated oppose button, mode cycling, normalized weaponBuff", async () => {
  await withFoundry({ rolls: [95, 10] }, async () => {
    // 4a. applyEngineAblative writes ablativeLayers flag without touching undeclared system.wounds.ablative
    const target = makeActor({ id: "t-abl" });
    const ab = await applyEngineAblative(target, { amount: 5, label: "Щит" }, "Тест");
    assert.equal(ab.amount, 5);
    assert.equal(ab.nextTotal, 5);
    assert.equal(target.getFlag(NS, "ablativeLayers").length, 1);
    assert.equal(target.updateCalls.some(u => "system.wounds.ablative" in u), false, "must not write undeclared system.wounds.ablative");

    // 4b. runEngineOpposedCheck does NOT emit button when attacker fails (roll 95 vs 55)
    const attacker = makeActor({ id: "att" });
    const extraFail = [];
    const oppFail = await runEngineOpposedCheck(attacker, { actorChar: "wp", targetChar: "wp", emitButton: true, label: "Тест" }, {}, [], extraFail);
    assert.equal(oppFail.eA.success, false);
    assert.equal(extraFail.some(l => l.includes("wh-leng-oppose-btn")), false, "no oppose button on attacker failure");

    const extraWin = [];
    const oppWin = await runEngineOpposedCheck(attacker, { actorChar: "wp", targetChar: "wp", emitButton: true, label: "Тест" }, {}, [], extraWin);
    assert.equal(oppWin.eA.success, true);
    assert.equal(extraWin.some(l => l.includes("wh-leng-oppose-btn")), true, "emits oppose button on attacker success");

    // 4c. applyEngineActiveEffect deletes prior AE in same groupKey + normalizes weaponBuff
    const marine = makeActor({ id: "m-grp" });
    const eng = { id: "Щит-Капитан", trait: "Школы Ка'та", icon: "spear" };
    const sp = { name: "Стойка" };
    await WAVE5_ACTION_HANDLERS.w5_kata_stance(marine, eng, sp, { stance: "kaptaris" });
    await WAVE5_ACTION_HANDLERS.w5_kata_stance(marine, eng, sp, { stance: "rendax" });
    assert.equal(marine.effects.length, 1, "switching Ka'tah stance replaces old groupKey AE");
    assert.equal(marine.effects[0].flags[NS].loyalEngineGroup, "kataStance");

    // Doctrina Wafer protector has NO duplicate testMods bs alongside wda.char.bs.mod; conqueror uses damageMod
    const cyb = makeActor({ id: "cyb" });
    await WAVE5_ACTION_HANDLERS.w5_doctrina_wafer(cyb, { id: "Магос Кибернетика", trait: "Пластины", icon: "gear" }, { name: "Пластина" }, { wafer: "protector" });
    assert.equal(cyb.effects.length, 1);
    assert.equal(cyb.effects[0].flags[NS].psyEffect.testMods.length, 0, "protector must not duplicate bs in testMods");
    await WAVE5_ACTION_HANDLERS.w5_doctrina_wafer(cyb, { id: "Магос Кибернетика", trait: "Пластины", icon: "gear" }, { name: "Пластина" }, { wafer: "conqueror" });
    assert.equal(cyb.effects.length, 1, "switching Doctrina Wafer replaces prior wafer AE");
    assert.equal(cyb.effects[0].flags[NS].psyEffect.weaponBuff.damageMod, 2);
    assert.equal(cyb.effects[0].flags[NS].psyEffect.weaponBuff.dmg, undefined);

    // 4d. Mode cycling for actWatchAmmo, actVindicareExitus, actVoidMasterHeart, actCircleOfJudgement
    const dw = makeActor({ id: "dw" });
    let ammoLeft = 4;
    const dwHelpers = { getValue: () => ammoLeft, setValue: async (v) => { ammoLeft = v; } };
    const w1 = await WAVE5_ACTION_HANDLERS.w5_watch_ammo(dw, { id: "Ветеран Караула Смерти", trait: "Караул", icon: "ammo" }, { name: "Магазин" }, {}, dwHelpers);
    const w2 = await WAVE5_ACTION_HANDLERS.w5_watch_ammo(dw, { id: "Ветеран Караула Смерти", trait: "Караул", icon: "ammo" }, { name: "Магазин" }, {}, dwHelpers);
    assert.equal(w1.ammo, "kraken");
    assert.equal(w2.ammo, "hellfire");
    assert.equal(dw.effects.length, 1, "cycling watchAmmo replaces old AE");
    assert.equal(dw.effects[0].flags[NS].psyEffect.weaponBuff.damageType, "chemical");

    const vin = makeActor({ id: "vin" });
    const v1 = await WAVE5_ACTION_HANDLERS.w5_vindicare_exitus(vin, { id: "Виндикар", trait: "Экзитус", icon: "aim" }, { name: "Экзитус" }, {});
    const v2 = await WAVE5_ACTION_HANDLERS.w5_vindicare_exitus(vin, { id: "Виндикар", trait: "Экзитус", icon: "aim" }, { name: "Экзитус" }, {});
    assert.equal(v1.round, "shieldbreaker");
    assert.equal(v2.round, "turbopenetrator");
    assert.equal(vin.effects[0].flags[NS].psyEffect.weaponBuff.penMod, 5);

    const vm = makeActor({ id: "vm" });
    const f1 = await WAVE5_ACTION_HANDLERS.w5_void_master_heart(vm, { id: "Пустотный Магистр", trait: "Мостик", icon: "helm" }, { name: "Фокус" }, {});
    const f2 = await WAVE5_ACTION_HANDLERS.w5_void_master_heart(vm, { id: "Пустотный Магистр", trait: "Мостик", icon: "helm" }, { name: "Фокус" }, {});
    assert.equal(f1.focus, "helm");
    assert.equal(f2.focus, "gunnery");
    assert.equal(vm.effects.length, 1);

    const champ = makeActor({ id: "ch" });
    const c1 = await WAVE5_ACTION_HANDLERS.w5_circle_of_judgement(champ, { id: "Чемпион Императора", trait: "Суд", icon: "sword" }, { name: "Круг" }, {});
    const c2 = await WAVE5_ACTION_HANDLERS.w5_circle_of_judgement(champ, { id: "Чемпион Императора", trait: "Суд", icon: "sword" }, { name: "Круг" }, {});
    assert.equal(c1.sign, "pen");
    assert.equal(c2.sign, "crit");

    // 4e. Confessor does not write undeclared system.insanity.value on non-character actors
    const daemonTarget = makeActor({ id: "dm-nc", type: "daemon", system: { insanity: undefined } });
    delete daemonTarget.system.insanity;
    await WAVE5_ACTION_HANDLERS.w5_confessor_seal(attacker, { id: "Исповедник", trait: "Исповедь", icon: "candle" }, { name: "Исповедь" }, { targetActor: daemonTarget });
    assert.equal(daemonTarget.updateCalls.some(u => "system.insanity.value" in u), false);

    // 4f. loyalist-elites-wave5.mjs weaponBuff specs normalized
    const rawJson = JSON.stringify(WAVE5_ENGINE_SPEND_UPGRADES);
    assert.ok(!/"weaponBuff":\{[^}]*"(?:dmg|pen|reliability)":/.test(rawJson), "no legacy dmg/pen/reliability in weaponBuff specs");
    assert.ok(!/"damageType":"C"/.test(rawJson), 'no "damageType":"C" in wave5 specs');
  });

  // 4g. chaos-gaps.mjs uses toggleStatusEffect("dead", { active: false }) instead of system.conditions.dead
  const chaosGapsSrc = fs.readFileSync(path.join(ROOT, "module/elite/chaos-gaps.mjs"), "utf8");
  assert.ok(!chaosGapsSrc.includes("system.conditions.dead"), "chaos-gaps.mjs must not write undeclared system.conditions.dead");
  assert.ok(chaosGapsSrc.includes('toggleStatusEffect?.("dead"'), "chaos-gaps.mjs must clear dead via toggleStatusEffect");
});

// ── 5. Navigator fatigueSelf & grade-scaled execution in powers.mjs ──────────

test("5. navigator.mjs navigatorFatigue reads fatigueSelf; powers.mjs rolls grade-scaled damage & emits warp/tainted/weaponProps", async () => {
  const course = findNavigatorPowerSpec("The Course Untravelled");
  const tides = findNavigatorPowerSpec("Tides of Time and Space");
  const vision = findNavigatorPowerSpec("Vision of Hell");
  const stare = findNavigatorPowerSpec("The Lidless Stare");

  assert.equal(navigatorFatigue(course, true, 1), 1);
  assert.equal(navigatorFatigue(tides, true, 1), 1);
  assert.equal(navigatorFatigue(vision, true, 1), 1);
  assert.equal(navigatorFatigue(stare, false, 2), 2);
  assert.equal(navigatorFatigue(stare, true, 1), 1);

  const navActor = makeActor({
    id: "nav1",
    system: { characteristics: { wp: { total: 60, bonus: 6 }, per: { total: 50, bonus: 5 } } }
  });
  const masterStare = {
    id: "np1",
    name: stare.name,
    type: "navigatorPower",
    system: { ...structuredClone(stare.system), grade: "master" }
  };

  await withFoundry({ rolls: [20, 14] }, async ({ messages, rolledFormulas }) => {
    const sheet = Object.assign(Object.create(PowerMixin.prototype), {
      actor: navActor,
      _getFatiguePenalty: () => 0,
      _addFatigue: async () => {}
    });
    await sheet._activateNavigatorPower(masterStare);
    assert.ok(rolledFormulas.includes("2d10+6"), `Master Lidless Stare should roll 2d10+6, rolled: ${rolledFormulas.join(", ")}`);
    const html = messages[0]?.content || "";
    assert.ok(html.includes('data-warp-soak="1"'), "emits data-warp-soak=1");
    assert.ok(html.includes('data-tainted="1"'), "emits data-tainted=1");
    assert.ok(html.includes('data-weapon-props="warpWeapon,tainted,concussive"'), "emits data-weapon-props from ev.weaponProps");
    assert.ok(html.includes('data-nav-grade="master"'), "passes grade to buildNavigatorActionButtonsHtml");
  });
});

// ── 6. Rituals: warpSoak, veilShifted anti-double-shift, no duplicate testMods ─

test("6. ritual-manifestation & rituals.mjs: warpSoak:true, veilShifted guard, no duplicate same-stat testMods", async () => {
  const ritualist = makeActor({ id: "rit1", system: { corruption: { value: 5 } } });

  // 6a. applyRitualAversion passes warpSoak: true
  let dmgOpts = null;
  await withFoundry({}, async () => {
    await applyRitualAversion(ritualist, {
      corruption: 2, damage: 12, penetration: 2,
      applyDamageFn: async (_a, opts) => { dmgOpts = opts; }
    });
  });
  assert.equal(dmgOpts?.warpSoak, true, "applyRitualAversion must pass warpSoak: true");

  // 6b. GM failure sets data-veil-shifted="1"; player failure sets "0" -> GM click shifts Veil ONCE
  await withFoundry({ rolls: [85, 5, 10], isGM: true }, async ({ sceneObj }) => {
    const htmlGm = await resolveRitualFailure({ type: "summon", name: "Призыв", aversionPerFail: 5 }, 1, 0, [], { actor: ritualist });
    assert.ok(htmlGm.includes('data-veil-shifted="1"'), "GM roll marks veilShifted=1");
    const manualAfterGm = sceneObj.getFlag(NS, "veil")?.manual || 0;
    assert.ok(manualAfterGm > 0, "GM roll shifted Veil once");

    // Clicking button with veilShifted="1" must NOT double-shift Veil
    await applyRitualAversionFromDataset(
      { actorUuid: ritualist.uuid, corruption: "0", damage: "0", veil: "2", veilShifted: "1" },
      { actor: ritualist, silent: true }
    );
    assert.equal(sceneObj.getFlag(NS, "veil")?.manual, manualAfterGm, "must not double-shift when veilShifted=1");

    // Clicking button from player roll (veilShifted="0") shifts Veil once
    await applyRitualAversionFromDataset(
      { actorUuid: ritualist.uuid, corruption: "0", damage: "0", veil: "2", veilShifted: "0" },
      { actor: ritualist, silent: true }
    );
    assert.equal(sceneObj.getFlag(NS, "veil")?.manual, manualAfterGm + 2, "must shift Veil once when veilShifted=0");
  });

  // 6c. Circle with testScope="wp" omits duplicate testMods; Curse with scope matching charMods omits duplicate testMods
  const circleWp = buildCircleActiveEffectData({ ritualName: "Круг Изоляции", dos: 2 });
  assert.ok(circleWp.changes.some(c => c.key === "wda.char.wp.mod"));
  assert.equal(circleWp.flags[NS].psyEffect.testMods.length, 0, "WP circle must not duplicate wp in testMods");

  const circleStealth = buildCircleActiveEffectData({ ritualName: "Круг Лжеца", dos: 2 });
  assert.equal(circleStealth.flags[NS].psyEffect.testMods.length, 1);
  assert.equal(circleStealth.flags[NS].psyEffect.testMods[0].auto, false);

  const curseWp = buildCurseActiveEffectData({ ritualName: "Проклятье Искушения", dos: 2 });
  assert.ok(curseWp.changes.some(c => c.key === "wda.char.wp.mod"));
  assert.equal(curseWp.flags[NS].psyEffect.testMods.length, 0, "WP curse must not duplicate wp in testMods");

  const curseAtk = buildCurseActiveEffectData({ ritualName: "Проклятье Кривой Руки", dos: 2 });
  assert.equal(curseAtk.flags[NS].psyEffect.testMods[0].auto, false);
});

// ── 7. Faith Powers Sheet: allyUuids, Grace flag clear, Blinding & Shield attrs ─

test("7. powers.mjs Faith fixes: allyUuids/prayerCasterUuid, Emperor's Grace flag clear, Blinding ignore-immune, Shield dispel isPsy=1", async () => {
  const caster = makeActor({ id: "cas1", name: "Канонисса", system: { wounds: { value: 4, max: 16, critical: 2 } } });
  const ally = makeActor({
    id: "aly1",
    name: "Сестра",
    flags: { piercingImpaled: [{ armorKey: "body" }], cripplingRating: 4, cripplingDamageType: "rending", cripplingLocation: "Торс" },
    system: { wounds: { value: 4, max: 14, critical: 2 }, conditions: { piercing: true, crippling: true } }
  });
  const prayerItem = { id: "pr1", type: "talent", name: "Император Защищает", system: { specialization: "Молитва Воодушевления" } };
  const graceItem = { id: "gr1", type: "talent", name: "The Emperor’s Grace / Милость Императора", system: { specialization: "Чудо Веры", tier: 3 } };
  const blindItem = { id: "bl1", type: "talent", name: "Blinding Radiance / Ослепительное Сияние", system: { specialization: "Чудо Веры", tier: 1 } };
  const shieldItem = { id: "sh1", type: "talent", name: "Shield Of Faith / Щит Веры", system: { specialization: "Чудо Веры", tier: 3 } };

  await withFoundry({ rolls: [10, 8, 10], targets: [{ actor: ally }], actors: [caster, ally] }, async ({ messages }) => {
    const sheet = Object.assign(Object.create(PowerMixin.prototype), { actor: caster, _getFatiguePenalty: () => 0 });

    await sheet._activateFaithPrayer(prayerItem);
    const apFlag = caster.getFlag(NS, "activePrayer");
    assert.deepEqual(apFlag.allyUuids, [ally.uuid]);
    assert.equal(apFlag.prayerCasterUuid, caster.uuid);
    assert.equal(apFlag.prayerCasterId, caster.id);
    const allyAe = ally.effects.find(e => e.flags?.[NS]?.faithPrayer);
    assert.equal(allyAe?.flags?.[NS]?.faithPrayer?.prayerCasterUuid, caster.uuid);
    assert.equal(allyAe?.flags?.[NS]?.faithPrayer?.prayerCasterId, caster.id);

    await sheet._activateFaithMiracle(graceItem);
    assert.deepEqual(ally.getFlag(NS, "piercingImpaled"), []);
    assert.equal(ally.getFlag(NS, "cripplingRating"), 0);
    assert.equal(ally.getFlag(NS, "cripplingDamageType"), "");
    assert.equal(ally.getFlag(NS, "cripplingLocation"), "");

    await sheet._activateFaithMiracle(blindItem);
    assert.ok(messages.at(-1).content.includes('data-wp-ignore-blinding-immune="1"'));

    await sheet._activateFaithMiracle(shieldItem);
    const shHtml = messages.at(-1).content;
    assert.ok(shHtml.includes('data-is-psy="1"'));
    assert.ok(shHtml.includes('data-faith-dispel="1"'));
    assert.ok(shHtml.includes('data-deg="prompt"'));
  });
});

// ── 8. Tech Execute (Logis canExecute, targets preserve, ratings) & Drugs ────

test("8. tech-execute.mjs gates Logis canExecute, preserves targets, emits corrosive/crippling/piercing; drugs.mjs rejects vehicles & avoids sticky instant drugs", async () => {
  // 8a. Logis spend blocked BEFORE spending Cognition/Energy
  const techPriest = makeActor({
    id: "tp1",
    flags: { logisData: { cur: 0, max: 3, targets: { t1: 2 } } },
    system: { cognition: { value: 5, max: 8 }, energy: { value: 5, max: 8, maxTotal: 8 }, noosphere: { connected: true } }
  });
  const logisSpendPower = {
    id: "lp1",
    type: "techPower",
    name: "Logarithm of Certainty / Логарифм Определённости",
    system: { subtype: "Логис", cognitionCost: 2, energyCost: 2, requiresTest: false, miracleType: "invocation" }
  };
  await withFoundry({ rolls: [15] }, async ({ warnings }) => {
    const res = await executeTechActivation({ actor: techPriest, _getFatiguePenalty: () => 0 }, logisSpendPower, { xVal: 1 });
    assert.equal(res, null, "insufficient LD must block execution");
    assert.equal(techPriest.system.cognition.value, 5, "Cognition must NOT be spent when blocked");
    assert.equal(techPriest.system.energy.value, 5, "Energy must NOT be spent when blocked");
    assert.ok(warnings.length > 0);
  });

  // 8b. Logis gain preserves targets on logisData flag + emits corrosive/crippling/piercing ratings
  const logisGainPower = {
    id: "lp2",
    type: "techPower",
    name: "Logis Input / Ввод Логиса",
    system: { subtype: "Логис", cognitionCost: 1, energyCost: 0, requiresTest: true, skill: "logic", miracleType: "invocation" }
  };
  const corrosiveTech = {
    id: "ct1",
    type: "techPower",
    name: "Кислотный Выброс",
    system: {
      cognitionCost: 0, energyCost: 0, requiresTest: false, miracleType: "anima",
      damage: "1d10+4", damageType: "chemical", penetration: 2,
      weaponProps: [{ key: "corrosive", rating: 3 }, { key: "crippling", rating: 2 }, { key: "piercing", rating: 1 }]
    }
  };
  await withFoundry({ rolls: [15, 7, 45] }, async ({ messages }) => {
    await executeTechActivation({ actor: techPriest, _getFatiguePenalty: () => 0 }, logisGainPower, {});
    const ldAfter = techPriest.getFlag(NS, "logisData");
    assert.equal(ldAfter.cur, 2, "5 DoS on Logis Input grants 1 + floor((5-1)/3) = 2 LD");
    assert.deepEqual(ldAfter.targets, { t1: 2 }, "must preserve existing logisData.targets");

    await executeTechActivation({ actor: techPriest, _getFatiguePenalty: () => 0 }, corrosiveTech, {});
    const html = messages.at(-1).content;
    assert.ok(html.includes('data-corrosive-rating="3"'));
    assert.ok(html.includes('data-crippling-rating="2"'));
    assert.ok(html.includes('data-piercing-rating="1"'));
  });

  // 8c. drugs.mjs: rejects vehicle/ship unless corrosive poison; self-applied Syntskin & Drukhari Detox don't stick isActive=true
  const drukhari = makeActor({ id: "dr1", system: { race: "drukhari", wounds: { value: 10, max: 14, critical: 0 } } });
  const vehicle = makeActor({ id: "veh1", name: "Леман Русс", type: "vehicle" });
  const syntskin = makeItems([{
    id: "d1", type: "drug", name: "Syntskin Spray",
    system: { drugCategory: "medicine", quantity: 2, duration: "", hasAfterEffect: false, statMods: {}, specialEffects: { removesWounds: 2 }, activeEffect: { isActive: false } }
  }])[0];
  const detox = makeItems([{
    id: "d2", type: "drug", name: "Drukhari Detox / Друкхарийский Детокс",
    system: { drugCategory: "medicine", drukhari: true, quantity: 2, duration: "", hasAfterEffect: true, afterEffect: "Оглушение", statMods: {}, specialEffects: { counteractsDrugs: true }, activeEffect: { isActive: false } }
  }])[0];

  await withFoundry({}, async ({ warnings }) => {
    const sheet = Object.assign(Object.create(DrugMixin.prototype), { actor: drukhari, _getFatiguePenalty: () => 0 });
    await sheet._applyDrug(syntskin, vehicle);
    assert.equal(syntskin.system.quantity, 2, "must reject vehicle target without consuming quantity");
    assert.ok(warnings.some(w => /технике|кораблю/i.test(w)));

    await sheet._applyDrug(syntskin);
    assert.equal(syntskin.system.quantity, 1);
    assert.equal(syntskin.system.activeEffect.isActive, false, "instant Syntskin Spray must not stick isActive=true");

    await sheet._applyDrug(detox);
    assert.equal(detox.system.quantity, 1);
    assert.equal(detox.system.activeEffect.isActive, false, "Drukhari Detox (skipStunAfterEffect) must not stick isActive=true");
  });
});

// ── 9. Active Buffs helper & listeners (necroReact, phaseOff, extractPiercing, logisData, wys) ─

test("9. active-buffs helper & listeners: weaponBuff damageMod, necroReact quality/label/guard, phaseOff items, extractPiercing card, logisData targets, wys ritualName", async () => {
  const bestMesh = {
    id: "imp-mesh",
    type: "implant",
    name: "Reactive Necrodermis Mesh / Реактивная Сетка Некродермиса",
    flags: { [NS]: { installed: true } },
    system: { category: "necrodermal", quality: "best", effects: { reactiveActionKey: "reactive_necrodermis_mesh" } }
  };
  const phaseTrait = { id: "tr-ph", type: "trait", name: "Phase / Фаза", system: { slug: "phase", active: true } };
  const phaseMod = { id: "am-ph", type: "armorMod", name: "Phase-Step Weave / Фазово-Шаговая Ткань", system: { active: true, effects: { grantsPhase: true } } };

  const actor = makeActor({
    id: "ab1",
    items: [bestMesh, phaseTrait, phaseMod],
    flags: {
      phasedIncorporeal: true,
      whatYouSow: { active: true, ritualName: "Проклятье Вечного Ужаса" },
      logisData: { cur: 2, max: 4, targets: { enemy1: 1 } },
      piercingImpaled: [{ armorKey: "leftArm", hitLocation: "Л. Рука", weaponName: "Копьё" }]
    },
    system: {
      conditions: { piercing: true },
      logisData: { hasLogis: true, cur: 2, max: 4 },
      necroReactions: [{ key: "reactive_necrodermis_mesh", itemId: "imp-mesh", name: bestMesh.name, quality: "best", cogCost: 1, label: "Реактивная Сетка (+3 AP · 1⚙)" }]
    }
  });

  // 9a. describeActiveEffect reads damageMod/penMod
  const desc = describeActiveEffect({
    id: "e1", name: "Бафф", changes: [],
    flags: { [NS]: { psyEffect: { sourceKind: "eliteEngine", weaponBuff: { enabled: true, damageMod: 3, penMod: 2 } } } }
  }, actor);
  assert.ok(desc.summary.includes("ур. +3") && desc.summary.includes("проб. +2"));

  // 9b. applyActiveBuffsContext: necro itemId/specKey/quality, What You Sow ritualName, Logis pill without +5
  const ctx = {};
  applyActiveBuffsContext(ctx, actor, actor.system, actor.items);
  const necroPill = ctx.mechanicalStatesList.find(s => s.kind === "necroReact");
  assert.equal(necroPill.itemId, "imp-mesh");
  assert.equal(necroPill.specKey, "reactive_necrodermis_mesh");
  assert.equal(necroPill.quality, "best");

  const wysPill = ctx.mechanicalStatesList.find(s => s.name.includes("Что Посеешь"));
  assert.ok(wysPill.name.includes("Проклятье Вечного Ужаса"));

  const ldPill = ctx.mechanicalStatesList.find(s => s.kind === "logisInc");
  assert.deepEqual(ldPill.tags, ["2/4 ЛД"]);

  // 9c. Listeners: necroReact (best quality + invalid guard), phaseOff, extractPiercing, logisInc
  await withFoundry({}, async ({ messages, warnings }) => {
    const btnNecroBest = makeFakeButton({ kind: "necroReact", itemId: "imp-mesh" });
    const btnNecroBad = makeFakeButton({ kind: "necroReact", itemId: "unknown_bogus_key" });
    const btnPhaseOff = makeFakeButton({ kind: "phaseOff" });
    const btnExtract = makeFakeButton({ kind: "extractPiercing" });
    const btnLogisInc = makeFakeButton({ kind: "logisInc" });

    const html = makeFakeHtml({ ".mech-state-off-btn[data-kind]": [btnNecroBest, btnNecroBad, btnPhaseOff, btnExtract, btnLogisInc] });
    bindActiveBuffs.call({ actor, isEditable: true }, html);

    // Invalid necro key must guard BEFORE spending Cognition
    await btnNecroBad.click();
    assert.equal(actor.system.cognition.value, 6, "invalid necroReact must NOT spend Cognition");
    assert.ok(warnings.length > 0);

    // Valid best-quality necroReact spends 1 Cog, creates +3 AP AE, prints evRes.label
    await btnNecroBest.click();
    assert.equal(actor.system.cognition.value, 5);
    assert.equal(actor.effects.at(-1).changes[0].value, "3", "must use installed implant best quality (+3 AP)");
    assert.ok(messages.at(-1).content.includes("Реактивная Сетка (+3 AP"));

    // phaseOff turns off flag AND active phase trait/armorMod
    await btnPhaseOff.click();
    assert.equal(actor.getFlag(NS, "phasedIncorporeal"), false);
    assert.equal(actor.items.get("tr-ph").system.active, false);
    assert.equal(actor.items.get("am-ph").system.active, false);

    // extractPiercing posts chat card with .wh-apply-dmg-btn for 1 Rending Pen 0 to Л. Рука
    await btnExtract.click();
    assert.equal(actor.system.conditions.piercing, false);
    const exHtml = messages.at(-1).content;
    assert.ok(exHtml.includes("wh-apply-dmg-btn"));
    assert.ok(exHtml.includes('data-damage="1"'));
    assert.ok(exHtml.includes('data-damage-type="rending"'));
    assert.ok(exHtml.includes('data-penetration="0"'));
    assert.ok(exHtml.includes('data-hit-location="Л. Рука"'));

    // logisInc preserves targets
    await btnLogisInc.click();
    assert.equal(actor.getFlag(NS, "logisData").cur, 3);
    assert.deepEqual(actor.getFlag(NS, "logisData").targets, { enemy1: 1 });
  });
});

// ── 10. Chat Hooks (.wh-nav-apply-btn, .wh-acid-blood-btn, .wh-leng-oppose-btn, Blinding bypass) & Surgeon ─

test("10. chat-abilities, weapon-prop-effects, and surgeon Scourge re-install", async () => {
  const victim = makeActor({
    id: "vic1",
    name: "Культист",
    system: {
      absorption: { head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, toughnessBonus: 4, armorOnly: { body: 4 }, immuneBlinding: true },
      skills: { athletics: { total: 68, rank: "veteran" } }
    },
    items: [{ id: "arm1", type: "armor", name: "Панцирь", system: { equipped: true, body: 5, head: 5, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 } }]
  });

  await withFoundry({ rolls: [25, 4, 80, 90], actors: [victim], controlled: [{ actor: victim }] }, async ({ messages, infos }) => {
    // 10a. .wh-nav-apply-btn parses data-nav-targets + object condition { key: "stunned", rounds: 2 } + fearRating/warpShock
    const navPayload = {
      powerName: "The Lidless Stare",
      targetScope: "enemies",
      conditions: [{ key: "stunned", rounds: 2 }],
      fearRating: 2,
      warpShock: { blockSafePsyMode: true, extraPhenomenaMod: 20 }
    };
    const navBtn = makeFakeButton({
      navTargets: JSON.stringify([victim.uuid]),
      navPayload: JSON.stringify(navPayload)
    });

    // 10b. .wh-acid-blood-btn passes corrosiveRating -> degrades armor
    const acidBtn = makeFakeButton({ rating: "3", sourceName: "Генокрад", attackerUuid: victim.uuid });

    // 10c. .wh-leng-oppose-btn resolves spec.targetSkill total (athletics = 68 instead of s = 45)
    const lengOppBtn = makeFakeButton({
      whLengOpposed: JSON.stringify({ label: "Таран", dos: 2, targetChar: "s", targetSkill: "athletics", targetMod: 0 })
    });

    // Clear controlled for navBtn to prove data-nav-targets works as fallback!
    globalThis.canvas.tokens.controlled = [];
    const html = makeFakeHtml({
      ".wh-nav-apply-btn": [navBtn],
      ".wh-acid-blood-btn": [acidBtn],
      ".wh-leng-oppose-btn[data-wh-leng-opposed]": [lengOppBtn]
    });
    bindChatAbilityHandlers({}, html);

    await navBtn.click();
    assert.equal(victim.system.conditions.stunned, true, "object condition key applied");
    assert.equal(victim.system.conditions.stunnedRounds, 2, "stunnedRounds set from object condition");
    assert.ok(infos.some(i => i.includes("Страх (2)")), "fearRating reported in notification");
    assert.ok(messages.some(m => m.content.includes("Страх (2)") && m.content.includes("Запрет Безопасного режима")));

    await acidBtn.click();
    const corroded = victim.items.get("arm1").getFlag(NS, "corrosiveDegraded");
    assert.equal(corroded?.body, 3, "Acid Blood must pass corrosiveRating and degrade armor AP by 3");

    const freshDefender = makeActor({
      id: "def-ath",
      name: "Боец",
      system: { skills: { athletics: { total: 68, rank: "veteran" } } }
    });
    globalThis.canvas.tokens.controlled = [{ actor: freshDefender }];
    await lengOppBtn.click();
    assert.ok(messages.at(-1).content.includes("= <b>68</b>"), `Expected athletics skill threshold 68, got: ${messages.at(-1).content}`);

    globalThis.canvas.tokens.controlled = [{ actor: victim }];

    // 10d. weapon-prop-effects.mjs bypasses immuneBlinding when wpIgnoreBlindingImmune="1"
    const blindBtn = makeFakeButton({
      wpKey: "blinding", wpLabel: "Ослепляющее (1)", wpCondition: "blinded",
      wpTestChar: "per", wpTestMod: "-10", wpIgnoreBlindingImmune: "1", wpRounds: "1"
    });
    bindWeaponPropEffectHandlers(makeFakeHtml({ ".wh-wprop-apply-btn": [blindBtn] }));
    await blindBtn.click();
    assert.equal(victim.system.conditions.blinded, true, "Blinding Radiance must bypass immuneBlinding");
  });

  // 10e. surgeon.mjs ensureScourgeNaturalWeapon creates weapon & deduplicates by grantedByImplantId (and wired into own/catalog/custom)
  globalThis.foundry = {
    applications: {
      api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (B) => B },
      sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
    },
    utils: { mergeObject: (a, b) => ({ ...a, ...b }), debounce: (f) => f }
  };
  const { ensureScourgeNaturalWeapon } = await import("../module/apps/surgeon.mjs");
  const scourgeActor = makeActor({ id: "sc1" });
  const beakImplant = { id: "imp-beak", type: "implant", name: "Beak / Клюв", system: { category: "bioimplant" } };
  const wpn1 = await ensureScourgeNaturalWeapon(scourgeActor, beakImplant);
  assert.ok(wpn1, "creates natural weapon for Scourge beak bioimplant");
  assert.equal(wpn1.flags[NS].grantedByImplantId, "imp-beak");
  const wpn2 = await ensureScourgeNaturalWeapon(scourgeActor, beakImplant);
  assert.equal(wpn2, null, "deduplicates by grantedByImplantId");

  const surgeonSrc = fs.readFileSync(path.join(ROOT, "module/apps/surgeon.mjs"), "utf8");
  const ensureCalls = (surgeonSrc.match(/this\._ensureScourgeNaturalWeapon\(/g) || []).length;
  assert.ok(ensureCalls >= 3, `Expected >= 3 _ensureScourgeNaturalWeapon call sites (own, catalog, custom), got ${ensureCalls}`);
});

// ── 11. Strict line limits & zero Cyrillic \b / \w across all touched files ──

test("11. Strict line limits (powers.mjs <= 998, ritual-manifestation.mjs <= 600, all non-constants <= 1000) & zero Cyrillic \\b/\\w", () => {
  const touchedNonConst = [
    "module/loyalists/boot.mjs",
    "module/loyalists/saint.mjs",
    "module/sheets/character/psy-rules.mjs",
    "module/sheets/character/psy-execute.mjs",
    "module/loyalists/actions/wave5-actions.mjs",
    "module/elite/chaos-gaps.mjs",
    "module/helpers/navigator.mjs",
    "module/combat/ritual-manifestation.mjs",
    "module/apps/veil/rituals.mjs",
    "module/sheets/character/powers.mjs",
    "module/sheets/character/tech-execute.mjs",
    "module/sheets/character/drugs.mjs",
    "module/sheets/helpers/active-buffs.mjs",
    "module/sheets/character/listeners/active-buffs.mjs",
    "module/hooks/chat-abilities.mjs",
    "module/hooks/weapon-prop-effects.mjs",
    "module/apps/surgeon.mjs"
  ];
  for (const rel of touchedNonConst) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    const cap = rel.endsWith("powers.mjs") ? 998 : (rel.endsWith("ritual-manifestation.mjs") ? 600 : 1000);
    assert.ok(lines <= cap, `${rel} exceeded line limit: ${lines} > ${cap}`);
    assert.doesNotMatch(src, /\\b[А-Яа-яЁё]|[А-Яа-яЁё]\\b/, `Cyrillic \\b in ${rel}`);
    assert.doesNotMatch(src, /\\w[А-Яа-яЁё]|[А-Яа-яЁё]\\w/, `Cyrillic \\w in ${rel}`);
  }
});
