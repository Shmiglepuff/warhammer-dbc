// tests/wave2-faith-miracles.test.mjs
// Полная проверка Wave 2A: 14 Чудес Веры, 12 Молитв Воодушевления, 3 траты Истинной Веры и Божественные Щиты.

import test from "node:test";
import assert from "node:assert/strict";

import { TOAD_MIRACLES } from "../module/constants/toad-extra.mjs";
import { PRAYER_NAMES } from "../module/constants/toad-meta.mjs";
import { LOYALIST_PRAYERS_LIBRARY } from "../module/constants/loyalists.mjs";
import {
  FAITH_NS,
  FAITH_MIRACLE_LIST,
  FAITH_MIRACLE_SPECS,
  FAITH_PRAYER_LIST,
  FAITH_PRAYER_SPECS,
  TRUE_FAITH_SPENDS,
  getFaithMiracleSpec,
  getFaithPrayerSpec,
  buildMiracleActiveEffectData,
  buildPrayerActiveEffectData,
  computeBlindingRadianceCorruptionDamage,
  canSpendShieldOfSpirit,
  canSpendAbhorCorruption,
  canSpendPriceOfFlesh
} from "../module/constants/faith-mechanics.mjs";
import { rollActiveShield } from "../module/combat/damage/shield-roll.mjs";
import {
  PowerMixin,
  stopSustainedMiracle,
  stopActivePrayer,
  spendTrueFaithAction,
  resetAbhorCorruption
} from "../module/sheets/character/powers.mjs";
import { applyFaithContext } from "../module/sheets/helpers/abilities.mjs";

function makeItems(list = []) {
  const arr = [...list];
  arr.get = (id) => arr.find(i => i.id === id) || null;
  arr.contents = arr;
  return arr;
}

function makeMockActor({
  id = "a1",
  name = "Сестра Амелия",
  isOwner = true,
  system = {},
  flags = {},
  items = [],
  effects = []
} = {}) {
  const flagStore = structuredClone(flags);
  const effectList = effects.map((e, idx) => ({ id: e.id || `ef-${idx + 1}`, ...e }));
  const actor = {
    id,
    uuid: `Actor.${id}`,
    name,
    type: "character",
    isOwner,
    system: structuredClone({
      alignment: "loyalist",
      race: "human",
      hasTrueFaith: true,
      possessed: false,
      faithPoints: { value: 3, max: 3 },
      fate: { value: 2, max: 3 },
      corruption: { value: 0 },
      wounds: { value: 12, max: 14, critical: 0 },
      conditions: { nullField: false },
      characteristics: {
        ws: { total: 40, bonus: 4 },
        bs: { total: 40, bonus: 4 },
        s: { total: 35, bonus: 3 },
        t: { total: 35, bonus: 3 },
        ag: { total: 35, bonus: 3 },
        int: { total: 35, bonus: 3 },
        per: { total: 35, bonus: 3 },
        wp: { total: 50, bonus: 5 },
        fel: { total: 40, bonus: 4 },
        inf: { total: 60, bonus: 6 }
      },
      experience: { spent: 7000 },
      groupSkills: { commonLore: [{ specialty: "Imperial Creed", rank: "knows" }] },
      imperialFaith: { traditionKey: "", tradition: "", patronSaint: "" },
      ...system
    }),
    flags: flagStore,
    items: makeItems(items),
    effects: effectList,
    getFlag(ns, key) {
      return flagStore?.[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      flagStore[ns] ??= {};
      flagStore[ns][key] = val;
    },
    async unsetFlag(ns, key) {
      if (flagStore?.[ns]) delete flagStore[ns][key];
    },
    async update(patch) {
      for (const [dotPath, val] of Object.entries(patch || {})) {
        const parts = dotPath.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          const p = parts[i];
          if (!cur[p] || typeof cur[p] !== "object") cur[p] = {};
          cur = cur[p];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = val;
      }
      return actor;
    },
    async createEmbeddedDocuments(type, docs) {
      if (type !== "ActiveEffect") return [];
      const created = docs.map((d, idx) => {
        const obj = { id: `ef-${effectList.length + idx + 1}-${Date.now()}`, ...structuredClone(d) };
        effectList.push(obj);
        return obj;
      });
      return created;
    },
    async deleteEmbeddedDocuments(type, ids) {
      if (type !== "ActiveEffect") return [];
      const rm = new Set(ids);
      for (let i = effectList.length - 1; i >= 0; i--) {
        if (rm.has(effectList[i].id)) effectList.splice(i, 1);
      }
      return ids;
    }
  };
  return actor;
}

function withFoundryEnv({ rolls = [15], targets = [], combat = null, isGM = false, dialogWait = null, dialogConfirm = true } = {}, fn) {
  const prev = {
    Roll: globalThis.Roll,
    ChatMessage: globalThis.ChatMessage,
    CONFIG: globalThis.CONFIG,
    game: globalThis.game,
    canvas: globalThis.canvas,
    ui: globalThis.ui,
    foundry: globalThis.foundry
  };
  const messages = [];
  const warnings = [];
  let rollIdx = 0;
  const rollSeq = Array.isArray(rolls) ? rolls : [rolls];

  globalThis.Roll = class StubRoll {
    constructor(formula) {
      this.formula = formula;
      this.total = rollSeq[Math.min(rollIdx, rollSeq.length - 1)];
    }
    async evaluate() {
      this.total = rollSeq[Math.min(rollIdx, rollSeq.length - 1)];
      rollIdx += 1;
      return this;
    }
    async render() { return `<div>${this.total}</div>`; }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "Система" }),
    create: async (data) => { messages.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "sounds/dice.wav" } };
  globalThis.canvas = { scene: { id: "scene-1" }, tokens: { placeables: targets } };
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m), info: () => {} } };
  globalThis.game = {
    settings: { get: () => "publicroll" },
    user: { id: isGM ? "gm1" : "u1", isGM, targets: new Set(targets) },
    actors: targets.map(t => t.actor).filter(Boolean),
    combat
  };
  globalThis.foundry = {
    utils: { deepClone: (x) => structuredClone(x) },
    applications: {
      api: {
        DialogV2: {
          confirm: async () => (typeof dialogConfirm === "function" ? dialogConfirm() : dialogConfirm),
          wait: async (cfg) => (typeof dialogWait === "function" ? dialogWait(cfg) : (dialogWait ?? "fel"))
        }
      }
    }
  };
  return Promise.resolve()
    .then(() => fn({ messages, warnings }))
    .finally(() => Object.assign(globalThis, prev));
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. 14 Miracles of Faith coverage & spec verification
// ═════════════════════════════════════════════════════════════════════════════

test("All 14 TOAD_MIRACLES resolve in FAITH_MIRACLE_SPECS with 0 missing and 0 orphans", () => {
  assert.equal(TOAD_MIRACLES.length, 14);
  assert.equal(FAITH_MIRACLE_LIST.length, 14);
  const matchedKeys = new Set();

  for (const m of TOAD_MIRACLES) {
    const specFull = getFaithMiracleSpec(m.name);
    assert.ok(specFull, `Missing spec for miracle: ${m.name}`);
    matchedKeys.add(specFull.key);

    const [enPart, ruPart] = m.name.split(" / ").map(s => s.trim());
    assert.equal(getFaithMiracleSpec(enPart)?.key, specFull.key, `EN lookup failed: ${enPart}`);
    assert.equal(getFaithMiracleSpec(ruPart)?.key, specFull.key, `RU lookup failed: ${ruPart}`);
    // Straight apostrophe compatibility
    assert.equal(getFaithMiracleSpec(enPart.replace(/\u2019/g, "'"))?.key, specFull.key);
    assert.equal(specFull.circle, m.circle, `Circle mismatch for ${m.name}`);
    assert.equal(specFull.sustained, m.sustained, `Sustained mismatch for ${m.name}`);
    assert.equal(specFull.alliesOnly, m.alliesOnly, `AlliesOnly mismatch for ${m.name}`);
    assert.equal(specFull.cooldown13h, m.cooldown13h, `Cooldown13h mismatch for ${m.name}`);
  }

  assert.equal(matchedKeys.size, 14, "Must match all 14 unique miracle specs (0 orphans)");
  assert.ok(FAITH_MIRACLE_SPECS["light of the emperor"]);
  assert.ok(FAITH_MIRACLE_SPECS["свет императора"]);
});

test("Each of the 14 Miracles builds valid ActiveEffect / attack / aura payloads", () => {
  // 1. Light Of The Emperor
  const aeLight = buildMiracleActiveEffectData({ id: "m1", name: "Light Of The Emperor / Свет Императора" }, getFaithMiracleSpec("Light Of The Emperor"), { casterId: "c1" });
  assert.equal(aeLight.flags[FAITH_NS].psyEffect.sourceKind, "faith");
  assert.equal(aeLight.flags[FAITH_NS].psyEffect.grantedTraits, "Fearless");
  assert.equal(aeLight.flags[FAITH_NS].psyEffect.testMods[0].mod, 30);

  // 2. Divine Deliverance
  const dd = getFaithMiracleSpec("Divine Deliverance");
  assert.equal(dd.type, "aura");
  assert.deepEqual(dd.auraTests.map(t => [t.char, t.mod]), [["fel", -10], ["wp", -10]]);

  // 3. Endless Crusade
  const ec = getFaithMiracleSpec("Endless Crusade");
  const aeEc = buildMiracleActiveEffectData({ id: "m3", name: ec.name }, ec, { casterId: "c1" });
  assert.deepEqual(ec.instantCleanse.clearConditions, ["stunned", "stupor"]);
  assert.equal(aeEc.flags[FAITH_NS].faithMiracle.ignoreFatigueLevels, 2);
  assert.ok(aeEc.flags[FAITH_NS].psyEffect.testMods.every(t => t.mod === 20));

  // 4. Holy Fusillade
  const hf = getFaithMiracleSpec("Holy Fusillade");
  assert.deepEqual(hf.weaponFilter, ["bolter", "flame", "melta"]);
  assert.equal(hf.flameSprayDodgePenalty, -10);
  assert.equal(hf.testMods.length, 3);

  // 5. Blinding Radiance + Cor > 20 helper
  const br = getFaithMiracleSpec("Blinding Radiance");
  assert.equal(br.type, "attack");
  assert.equal(br.attack.blast, 5);
  assert.equal(br.attack.sanctified, true);
  assert.deepEqual(computeBlindingRadianceCorruptionDamage({ system: { corruption: { value: 20 } } }), { affected: false, corruption: 20, damage: 0 });
  assert.deepEqual(computeBlindingRadianceCorruptionDamage({ system: { corruption: { value: 35 } } }), { affected: true, corruption: 35, damage: 3 });

  // 6. Divine Guidance
  const aeDg = buildMiracleActiveEffectData({ id: "m6", name: "Divine Guidance" }, getFaithMiracleSpec("Divine Guidance"), { casterId: "c1" });
  assert.deepEqual(aeDg.changes, [{ key: "wda.char.bs.mod", mode: 2, value: "10" }]);
  assert.equal(aeDg.flags[FAITH_NS].psyEffect.weaponBuff.penMod, 2);
  assert.equal(aeDg.flags[FAITH_NS].faithMiracle.aimCostReduceAP, 1);

  // 7. The Emperor's Deliverance
  const aeEd = buildMiracleActiveEffectData({ id: "m7", name: "The Emperor's Deliverance" }, getFaithMiracleSpec("The Emperor's Deliverance"), { casterId: "c1" });
  assert.equal(aeEd.flags[FAITH_NS].psyEffect.weaponBuff.dmgBonus, 2);
  assert.equal(aeEd.flags[FAITH_NS].psyEffect.weaponBuff.damageMod, 2);
  assert.equal(aeEd.flags[FAITH_NS].psyEffect.weaponBuff.addProps[0].key, "wrecker");
  assert.equal(aeEd.flags[FAITH_NS].faithMiracle.sprayConeAngle, 60);

  // 8. Pure Faith
  const aePf = buildMiracleActiveEffectData({ id: "m8", name: "Pure Faith" }, getFaithMiracleSpec("Pure Faith"), { casterId: "c1" });
  assert.equal(aePf.flags[FAITH_NS].faithMiracle.faithShield.rating, 50);
  assert.equal(aePf.flags[FAITH_NS].faithMiracle.faithShield.nature, "divine");
  assert.equal(aePf.flags[FAITH_NS].faithMiracle.faithShield.oncePerRound, true);

  // 9. Purge The Unclean
  const ptu = getFaithMiracleSpec("Purge The Unclean");
  assert.equal(ptu.attack.damageFormula, "2d10+6");
  assert.equal(ptu.attack.damageType, "energy");
  assert.equal(ptu.attack.subtype, "Fl");
  assert.equal(ptu.attack.penetration, 5);
  assert.equal(ptu.attack.noPhenomena, true);
  assert.equal(ptu.attack.noSprayJam, true);

  // 10. Hand Of The Emperor
  const aeHand = buildMiracleActiveEffectData({ id: "m10", name: "Hand Of The Emperor" }, getFaithMiracleSpec("Hand Of The Emperor"), { casterId: "c1" });
  assert.deepEqual(aeHand.changes, [
    { key: "wda.char.s.mod", mode: 2, value: "10" },
    { key: "wda.char.t.mod", mode: 2, value: "10" },
    { key: "wda.char.s.unnatural", mode: 2, value: "2" },
    { key: "wda.char.t.unnatural", mode: 2, value: "2" }
  ]);
  assert.equal(aeHand.flags[FAITH_NS].psyEffect.grantedTraits, "Fearless");
  assert.deepEqual(aeHand.flags[FAITH_NS].psyEffect.testMods[0].scope, "stealth");
  assert.equal(aeHand.flags[FAITH_NS].psyEffect.testMods[0].mod, -30);
  assert.equal(aeHand.flags[FAITH_NS].faithMiracle.noMaxWoundsFromT, true);

  // 11. The Emperor's Grace
  const aeGrace = buildMiracleActiveEffectData({ id: "m11", name: "The Emperor's Grace" }, getFaithMiracleSpec("The Emperor's Grace"), { casterId: "c1" });
  assert.equal(aeGrace.flags[FAITH_NS].faithMiracle.graceFatalSave, true);
  assert.equal(aeGrace.flags[FAITH_NS].faithMiracle.graceFatalSaveUsed, false);

  // 12. Shield Of Faith
  const aeSof = buildMiracleActiveEffectData({ id: "m12", name: "Shield Of Faith" }, getFaithMiracleSpec("Shield Of Faith"), { casterId: "c1" });
  assert.equal(aeSof.flags[FAITH_NS].faithMiracle.faithShield.rating, 45);
  assert.equal(aeSof.flags[FAITH_NS].faithMiracle.faithShield.nature, "divine");
  assert.equal(aeSof.flags[FAITH_NS].faithMiracle.faithShield.ignoresNullField, true);

  // 13. Spirit Of The Martyr
  const aeSotm = buildMiracleActiveEffectData({ id: "m13", name: "Spirit Of The Martyr" }, getFaithMiracleSpec("Spirit Of The Martyr"), { casterId: "c1", durationRounds: 3 });
  assert.equal(aeSotm.duration.rounds, 3);
  assert.equal(aeSotm.flags[FAITH_NS].faithMiracle.spiritOfMartyr, true);
  assert.equal(aeSotm.flags[FAITH_NS].faithMiracle.fatigueOnEnd, 3);
  assert.equal(aeSotm.flags[FAITH_NS].faithMiracle.alliesOnly, true);

  // 14. The Emperor's Wrath
  const aeWrath = buildMiracleActiveEffectData({ id: "m14", name: "The Emperor's Wrath" }, getFaithMiracleSpec("The Emperor's Wrath"), { casterId: "c1" });
  assert.equal(aeWrath.flags[FAITH_NS].psyEffect.weaponBuff.addProps[0].key, "reliable");
  assert.equal(aeWrath.flags[FAITH_NS].faithMiracle.extraAP, 1);
  assert.equal(aeWrath.flags[FAITH_NS].faithMiracle.maxAttacksPerRound, 2);
  assert.equal(aeWrath.flags[FAITH_NS].faithMiracle.alliesOnly, true);
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. 12 Squad Prayers coverage & AE builder (with Ebon Chalice + Martyrdom +20 cap)
// ═════════════════════════════════════════════════════════════════════════════

test("All 12 Squad Prayers resolve in FAITH_PRAYER_SPECS with 0 missing and build valid ActiveEffects", () => {
  assert.equal(PRAYER_NAMES.size, 12);
  assert.equal(LOYALIST_PRAYERS_LIBRARY.length, 12);
  assert.equal(FAITH_PRAYER_LIST.length, 12);

  const matchedKeys = new Set();
  for (const p of LOYALIST_PRAYERS_LIBRARY) {
    assert.ok(PRAYER_NAMES.has(p.name), `Prayer ${p.name} missing from PRAYER_NAMES`);
    const spec = getFaithPrayerSpec(p.name);
    assert.ok(spec, `Missing prayer spec: ${p.name}`);
    matchedKeys.add(spec.key);

    const ae = buildPrayerActiveEffectData(
      { id: `pr-${spec.key}`, name: p.name },
      { rounds: 4, effectBonus: 15, ebonBonus: 5, martyrBonus: 5, casterId: "c1", casterName: "Канонисса" }
    );
    assert.equal(ae.duration.rounds, 4);
    assert.equal(ae.flags[FAITH_NS].psyEffect.sourceKind, "faith");
    assert.equal(ae.flags[FAITH_NS].faithPrayer.key, spec.key);
    assert.ok(ae.flags[FAITH_NS].psyEffect.testMods.length >= 1);
    for (const tm of ae.flags[FAITH_NS].psyEffect.testMods) {
      assert.ok(tm.mod <= 20, `Prayer ${p.name} exceeded +20 cap: ${tm.mod}`);
    }
  }
  assert.equal(matchedKeys.size, 12);
  assert.ok(FAITH_PRAYER_SPECS["император защищает"]);

  // Verify +20 cap enforcement even with Ebon Chalice + Martyrdom on morale/fear prayer
  const aeCap = buildPrayerActiveEffectData(
    { id: "p-prot", name: "Император Защищает" },
    { rounds: 3, effectBonus: 18, ebonBonus: 5, martyrBonus: 5, casterId: "c1" }
  );
  assert.equal(aeCap.flags[FAITH_NS].faithPrayer.moraleBonus, 20);
  assert.equal(aeCap.flags[FAITH_NS].psyEffect.testMods[0].mod, 20);
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. True Faith 3 Active Spends (validators + execution)
// ═════════════════════════════════════════════════════════════════════════════

test("True Faith spend validators enforce Cor > 20, nullField, 1/session Abhor, and Cor 100 Price of Flesh", () => {
  assert.equal(Object.keys(TRUE_FAITH_SPENDS).length, 3);

  const okActor = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 2, max: 3 }, fate: { value: 1, max: 2 }, corruption: { value: 20 } } });
  assert.equal(canSpendShieldOfSpirit(okActor).ok, true);
  assert.equal(canSpendAbhorCorruption(okActor).ok, true);
  assert.equal(canSpendAbhorCorruption(okActor).defaultCost.mode, "2faith");
  assert.equal(canSpendPriceOfFlesh(okActor).ok, false);

  // Cor 21 blocks Shield of Spirit & Abhor Corruption, NOT Price of Flesh (needs Cor 100)
  const cor21 = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 3, max: 3 }, corruption: { value: 21 } } });
  assert.equal(canSpendShieldOfSpirit(cor21).ok, false);
  assert.equal(canSpendAbhorCorruption(cor21).ok, false);
  assert.equal(canSpendPriceOfFlesh(cor21).ok, false);

  // Null field blocks Shield of Spirit & Abhor Corruption
  const nullActor = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 3, max: 3 }, conditions: { nullField: true } } });
  assert.equal(canSpendShieldOfSpirit(nullActor).ok, false);
  assert.equal(canSpendAbhorCorruption(nullActor).ok, false);

  // Abhor Corruption: 1 Faith + 1 Fate works; 0 Faith + 3 Fate does NOT work
  const oneAndOne = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 1, max: 3 }, fate: { value: 1, max: 2 } } });
  assert.equal(canSpendAbhorCorruption(oneAndOne).ok, true);
  assert.equal(canSpendAbhorCorruption(oneAndOne).defaultCost.mode, "1faith1fate");

  const zeroFaith = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 0, max: 3 }, fate: { value: 3, max: 3 } } });
  assert.equal(canSpendShieldOfSpirit(zeroFaith).ok, false);
  assert.equal(canSpendAbhorCorruption(zeroFaith).ok, false);

  // Price of Flesh: available at Cor 100, blocked if possessed / faithLocked / used
  const cor100 = makeMockActor({ system: { hasTrueFaith: true, corruption: { value: 100 } } });
  assert.equal(canSpendPriceOfFlesh(cor100).ok, true);
  assert.equal(canSpendPriceOfFlesh(cor100).nextCorruption, 90);

  const cor100Locked = makeMockActor({ system: { hasTrueFaith: true, corruption: { value: 100 } }, flags: { [FAITH_NS]: { faithLocked: true } } });
  assert.equal(canSpendPriceOfFlesh(cor100Locked).ok, false);
});

test("spendTrueFaithAction deducts resources, sets flags, and reduces Cor 100 -> 90", async () => {
  await withFoundryEnv({ isGM: true }, async ({ messages }) => {
    const actor = makeMockActor({ system: { hasTrueFaith: true, faithPoints: { value: 3, max: 3 }, fate: { value: 2, max: 2 }, corruption: { value: 5 } } });

    // 1. Shield of Spirit (-1 Faith)
    const r1 = await spendTrueFaithAction(actor, "shieldOfSpirit", { interactive: false });
    assert.equal(r1.ok, true);
    assert.equal(actor.system.faithPoints.value, 2);

    // 2. Abhor Corruption (1+1 payment mode)
    const r2 = await spendTrueFaithAction(actor, "abhorCorruption", { paymentMode: "1faith1fate", interactive: false });
    assert.equal(r2.ok, true);
    assert.equal(actor.system.faithPoints.value, 1);
    assert.equal(actor.system.fate.value, 1);
    assert.equal(actor.getFlag(FAITH_NS, "abhorCorruptionUsed"), true);

    // Second attempt in same session is blocked
    const r2b = await spendTrueFaithAction(actor, "abhorCorruption", { interactive: false });
    assert.equal(r2b.ok, false);

    // GM reset unlocks it again
    await resetAbhorCorruption(actor);
    assert.equal(actor.getFlag(FAITH_NS, "abhorCorruptionUsed"), undefined);

    // 3. Price of Flesh at Cor 100 -> 90 (1/life)
    actor.system.corruption.value = 100;
    const r3 = await spendTrueFaithAction(actor, "priceOfFlesh", { sacrifice: "левый глаз", interactive: false });
    assert.equal(r3.ok, true);
    assert.equal(actor.system.corruption.value, 90);
    assert.equal(actor.getFlag(FAITH_NS, "priceOfFleshUsed"), true);
    assert.equal(actor.getFlag(FAITH_NS, "priceOfFleshSacrifice"), "левый глаз");

    // Second attempt in life is blocked even if Cor reaches 100 again
    actor.system.corruption.value = 100;
    const r3b = await spendTrueFaithAction(actor, "priceOfFlesh", { sacrifice: "рука", interactive: false });
    assert.equal(r3b.ok, false);
    assert.equal(messages.length, 3);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. Divine Shields in rollActiveShield (Shield Of Faith & Pure Faith)
// ═════════════════════════════════════════════════════════════════════════════

test("rollActiveShield: Shield Of Faith (1-45 divine) ignores Sanctified (skipWarp), nullField, ignoreDome, Distortion, and never overloads", async () => {
  const aeSof = buildMiracleActiveEffectData({ id: "m-sof", name: "Shield Of Faith / Щит Веры" }, getFaithMiracleSpec("Shield Of Faith"), { casterId: "c1" });
  const defender = makeMockActor({
    id: "def1",
    name: "Сестра Целестина",
    system: { conditions: { nullField: true } },
    effects: [aeSof]
  });

  // Roll 1: blocks, does NOT overload, survives skipWarp + ignoreDome + distortion + nullField
  await withFoundryEnv({ rolls: [1] }, async ({ messages }) => {
    const res = await rollActiveShield(defender, { skipWarp: true, ignoreDome: true, distortionRating: 3 });
    assert.deepEqual(res, { blocked: true, overloaded: false });
    assert.match(messages[0].content, /Щит Веры/);
    assert.match(messages[0].content, /Божественный/);
  });

  // Roll 45: blocks; Roll 46: fails
  await withFoundryEnv({ rolls: [45] }, async () => {
    assert.deepEqual(await rollActiveShield(defender, { skipWarp: true }), { blocked: true, overloaded: false });
  });
  await withFoundryEnv({ rolls: [46] }, async () => {
    assert.deepEqual(await rollActiveShield(defender, { skipWarp: true }), { blocked: false, overloaded: false });
  });
});

test("rollActiveShield: Pure Faith (1-50 divine) requires W+0, 1/round vs Heretic/Daemon, ignores Sanctified, suppressed in nullField", async () => {
  const aePf = buildMiracleActiveEffectData({ id: "m-pf", name: "Pure Faith / Чистая Вера" }, getFaithMiracleSpec("Pure Faith"), { casterId: "c1" });
  const combat = { started: true, id: "cmb1", round: 2, turn: 0 };

  // Null field suppresses Pure Faith
  const defNull = makeMockActor({ system: { conditions: { nullField: true } }, effects: [aePf] });
  await withFoundryEnv({ rolls: [20, 30], combat }, async () => {
    assert.equal(await rollActiveShield(defNull, { isHereticOrDaemon: true }), null);
  });

  // Non-heretic/daemon attack skips Pure Faith
  const defOk = makeMockActor({ system: { characteristics: { wp: { total: 50, bonus: 5 } } }, effects: [aePf] });
  await withFoundryEnv({ rolls: [20, 30], combat }, async () => {
    assert.equal(await rollActiveShield(defOk, { isHereticOrDaemon: false }), null);
  });

  // Heretic/daemon attack: W+0 succeeds (roll 25 <= 50) -> shield roll 48 <= 50 -> blocked, NOT skipped by skipWarp!
  await withFoundryEnv({ rolls: [25, 48], combat }, async ({ messages }) => {
    const res = await rollActiveShield(defOk, { isHereticOrDaemon: true, skipWarp: true });
    assert.deepEqual(res, { blocked: true, overloaded: false });
    assert.equal(defOk.getFlag(FAITH_NS, "pureFaithUsedRound"), 2);
    assert.match(messages[0].content, /Чистая Вера/);
    assert.match(messages[0].content, /Божественный/);

    // Second attack in SAME combat round (round 2) cannot trigger Pure Faith again!
    const res2 = await rollActiveShield(defOk, { isHereticOrDaemon: true, skipWarp: true });
    assert.equal(res2, null);
  });

  // Next combat round (round 3): W+0 fails (roll 88 > 50) -> pureFaithFailed
  const nextCombat = { started: true, id: "cmb1", round: 3, turn: 0 };
  await withFoundryEnv({ rolls: [88], combat: nextCombat }, async ({ messages }) => {
    const res = await rollActiveShield(defOk, { isHereticOrDaemon: true });
    assert.deepEqual(res, { blocked: false, overloaded: false, pureFaithFailed: true });
    assert.match(messages[0].content, /провален/);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Sheet activation flows: Miracles, Prayers, Sustained cleanup & Context
// ═════════════════════════════════════════════════════════════════════════════

test("_activateFaithMiracle: Purge The Unclean, Blinding Radiance, Divine Deliverance emit live chat buttons", async () => {
  const caster = makeMockActor({ id: "c1", name: "Канонисса Вера" });
  const sheet = Object.assign(Object.create(PowerMixin.prototype), { actor: caster, _getFatiguePenalty: () => 0 });

  const purgeItem = { id: "m-purge", type: "talent", name: "Purge The Unclean / Убей Нечистого", system: { specialization: "Чудо Веры", tier: 2, benefit: "2d10+6 E(Fl)" } };
  await withFoundryEnv({ rolls: [18] }, async ({ messages }) => {
    await sheet._activateFaithMiracle(purgeItem);
    const html = messages[0].content;
    assert.match(html, /class="wh-apply-dmg-btn"/);
    assert.match(html, /data-damage="18"/);
    assert.match(html, /data-penetration="5"/);
    assert.match(html, /data-damage-type="energy"/);
    assert.match(html, /data-subtype="Fl"/);
    assert.match(html, /data-sanctified="1"/);
    assert.match(html, /data-weapon-props="flame,sanctified,spray"/);
    assert.match(html, /class="wh-wprop-apply-btn"/);
    assert.match(html, /data-wp-key="flame"/);
  });

  const corEnemy = makeMockActor({ id: "e1", name: "Культист", system: { corruption: { value: 42 } } });
  const pureAlly = makeMockActor({ id: "a2", name: "Страж", system: { corruption: { value: 10 } } });
  const blindItem = { id: "m-blind", type: "talent", name: "Blinding Radiance / Ослепительное Сияние", system: { specialization: "Чудо Веры", tier: 1, benefit: "Blast (5)" } };
  await withFoundryEnv({ targets: [{ actor: corEnemy }, { actor: pureAlly }] }, async ({ messages }) => {
    await sheet._activateFaithMiracle(blindItem);
    const html = messages[0].content;
    assert.match(html, /data-wp-key="blinding"/);
    assert.match(html, /data-damage="4"/);
    assert.match(html, /data-unsoakable="1"/);
    assert.match(html, /Культист/);
    assert.doesNotMatch(html, /Страж \(Cor/);
  });

  const ddItem = { id: "m-dd", type: "talent", name: "Divine Deliverance / Божественное Избавление", system: { specialization: "Чудо Веры", tier: 1, benefit: "Aura" } };
  await withFoundryEnv({}, async ({ messages }) => {
    await sheet._activateFaithMiracle(ddItem);
    const html = messages[0].content;
    assert.match(html, /data-wp-key="faithDeliveranceCmd"/);
    assert.match(html, /data-wp-test-char="fel"/);
    assert.match(html, /data-wp-key="faithDeliveranceSolo"/);
    assert.match(html, /data-wp-test-char="wp"/);
  });
});

test("_activateFaithMiracle: Grace heal/cleanse, Sustained replacement, Spirit Of The Martyr alliesOnly, stopSustainedMiracle", async () => {
  const caster = makeMockActor({
    id: "c1", name: "Сестра Юлия",
    system: {
      wounds: { value: 5, max: 14, critical: 4 },
      conditions: { bleeding: true, bleedingLevel: 2, crippling: true, piercing: true, stunned: true, stunnedRounds: 2, stupor: true }
    }
  });
  const ally = makeMockActor({
    id: "ally1", name: "Брат Марк",
    system: { wounds: { value: 4, max: 16, critical: 3 }, conditions: { bleeding: true, stunned: true } }
  });
  const sheet = Object.assign(Object.create(PowerMixin.prototype), { actor: caster, _getFatiguePenalty: () => 0 });

  // 1. The Emperor's Grace heals & cleanses both caster and targeted ally + adds graceFatalSave AE
  const graceItem = { id: "m-grace", type: "talent", name: "The Emperor’s Grace / Милость Императора", system: { specialization: "Чудо Веры", tier: 3 } };
  await withFoundryEnv({ rolls: [7], targets: [{ actor: ally }], isGM: true }, async () => {
    await sheet._activateFaithMiracle(graceItem);
    assert.equal(caster.system.wounds.critical, 0);
    assert.equal(caster.system.wounds.value, 12);
    assert.equal(caster.system.conditions.bleeding, false);
    assert.equal(caster.system.conditions.stunned, false);
    assert.equal(caster.system.conditions.stupor, false);
    assert.equal(ally.system.wounds.critical, 0);
    assert.equal(ally.system.wounds.value, 11);
    assert.equal(caster.effects.some(e => e.flags[FAITH_NS].faithMiracle.graceFatalSave), true);
    assert.equal(ally.effects.some(e => e.flags[FAITH_NS].faithMiracle.graceFatalSave), true);
  });

  // 2. Activating a new sustained miracle (Light Of The Emperor) replaces Grace's sustained AE on caster & ally
  const lightItem = { id: "m-light", type: "talent", name: "Light Of The Emperor / Свет Императора", system: { specialization: "Чудо Веры", tier: 1 } };
  await withFoundryEnv({ targets: [{ actor: ally }], isGM: true }, async () => {
    await sheet._activateFaithMiracle(lightItem);
    assert.equal(caster.effects.filter(e => e.flags[FAITH_NS]?.faithMiracle?.sustained).length, 1);
    assert.equal(caster.effects[0].flags[FAITH_NS].faithMiracle.key, "lightOfTheEmperor");
    assert.equal(ally.effects.filter(e => e.flags[FAITH_NS]?.faithMiracle?.sustained).length, 1);
    assert.equal(ally.effects[0].flags[FAITH_NS].faithMiracle.key, "lightOfTheEmperor");
  });

  // 3. stopSustainedMiracle cleanly removes sustained AEs and unsets sustainedMiracle flag
  await withFoundryEnv({ targets: [{ actor: ally }], isGM: true }, async () => {
    const res = await stopSustainedMiracle(caster);
    assert.equal(res.ok, true);
    assert.equal(res.removedCount, 2);
    assert.equal(caster.effects.length, 0);
    assert.equal(ally.effects.length, 0);
    assert.equal(caster.getFlag(FAITH_NS, "sustainedMiracle"), undefined);
  });

  // 4. Spirit Of The Martyr is alliesOnly -> applies timed AE ONLY to ally, NOT caster!
  const martyrItem = { id: "m-martyr", type: "talent", name: "Spirit Of The Martyr / Дух Мученика", system: { specialization: "Чудо Веры", tier: 3 } };
  await withFoundryEnv({ rolls: [3], targets: [{ actor: ally }], isGM: true }, async () => {
    await sheet._activateFaithMiracle(martyrItem);
    assert.equal(caster.effects.length, 0, "alliesOnly miracle must NOT apply to caster");
    assert.equal(ally.effects.length, 1);
    assert.equal(ally.effects[0].duration.rounds, 3);
    assert.equal(ally.effects[0].flags[FAITH_NS].faithMiracle.spiritOfMartyr, true);
  });
});

test("_activateFaithPrayer applies real AE to caster + owned allies, replaces old prayer, detects tookUnsoakedCombatDamage", async () => {
  const p1 = { id: "pr1", type: "talent", name: "Император Защищает", system: { specialization: "Молитва Воодушевления", benefit: "+10 к Страху" } };
  const p2 = { id: "pr2", type: "talent", name: "Псалом Непоколебимых", system: { specialization: "Молитва Воодушевления", benefit: "+10 к Морали" } };
  const caster = makeMockActor({
    id: "c1", name: "Проповедник",
    system: {
      loyalAffil: "Орден Эбенового Кубка",
      wounds: { value: 14, max: 14, critical: 0 },
      imperialFaith: { traditionKey: "martyrdom", tradition: "Культ Мученичества", patronSaint: "" }
    },
    flags: { [FAITH_NS]: { tookUnsoakedCombatDamage: true } },
    items: [p1, p2]
  });
  const ownedAlly = makeMockActor({ id: "a1", name: "Гвардеец", isOwner: true });
  const unownedAlly = makeMockActor({ id: "a2", name: "Союзник Игрока 2", isOwner: false });
  const sheet = Object.assign(Object.create(PowerMixin.prototype), { actor: caster, _getFatiguePenalty: () => 0 });

  await withFoundryEnv({ rolls: [10], targets: [{ actor: ownedAlly }, { actor: unownedAlly }], isGM: false }, async ({ messages }) => {
    await sheet._activateFaithPrayer(p1);
    // Ebon Chalice (+5) + Martyrdom via tookUnsoakedCombatDamage (+5) => 10+5+5 = 20 (capped at 20)
    assert.equal(caster.effects.length, 1);
    assert.equal(caster.effects[0].flags[FAITH_NS].faithPrayer.moraleBonus, 20);
    assert.equal(ownedAlly.effects.length, 1);
    assert.equal(ownedAlly.effects[0].flags[FAITH_NS].faithPrayer.key, "emperorProtects");
    assert.equal(unownedAlly.effects.length, 0);
    assert.match(messages[0].content, /Союзник Игрока 2/);

    // Reading a second prayer replaces the first faithPrayer AE (no illegal stacking!)
    await sheet._activateFaithPrayer(p2);
    assert.equal(caster.effects.length, 1);
    assert.equal(caster.effects[0].flags[FAITH_NS].faithPrayer.key, "psalmOfSteadfast");
    assert.equal(ownedAlly.effects.length, 1);
    assert.equal(ownedAlly.effects[0].flags[FAITH_NS].faithPrayer.key, "psalmOfSteadfast");

    // stopActivePrayer cleans up prayer AEs
    await stopActivePrayer(caster);
    assert.equal(caster.effects.length, 0);
    assert.equal(ownedAlly.effects.length, 0);
  });
});

test("applyFaithContext populates faithSustained and trueFaithSpends correctly", () => {
  const mItem = { id: "m-sof", type: "talent", name: "Shield Of Faith / Щит Веры", system: { specialization: "Чудо Веры", tier: 3, benefit: "Щит 1–45" } };
  const actor = makeMockActor({
    system: { hasTrueFaith: true, faithPoints: { value: 2, max: 3 }, corruption: { value: 100 } },
    flags: { [FAITH_NS]: { sustainedMiracle: { id: "m-sof", name: "Shield Of Faith / Щит Веры", key: "shieldOfFaith" } } },
    items: [mItem]
  });
  const ctx = {};
  applyFaithContext(ctx, actor, actor.system, [...actor.items], true);
  assert.ok(ctx.faithSustained);
  assert.equal(ctx.faithSustained.id, "m-sof");
  assert.equal(ctx.faithMiracles[0].sustainedActive, true);
  assert.equal(ctx.trueFaithSpends.shieldOfSpirit.disabled, true, "Cor 100 blocks Shield of Spirit");
  assert.equal(ctx.trueFaithSpends.abhorCorruption.disabled, true, "Cor 100 blocks Abhor Corruption");
  assert.equal(ctx.trueFaithSpends.priceOfFlesh.disabled, false, "Cor 100 unlocks Price of Flesh");
  assert.equal(ctx.trueFaithSpends.priceOfFlesh.urgent, true);
});
