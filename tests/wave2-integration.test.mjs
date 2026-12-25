import test from "node:test";
import assert from "node:assert/strict";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import { evaluateFatiguePenalty } from "../module/helpers/fatigue.mjs";
import { applyActiveBuffsContext, describeActiveEffect } from "../module/sheets/helpers/active-buffs.mjs";
import { buildMiracleActiveEffectData, getFaithMiracleSpec } from "../module/constants/faith-mechanics.mjs";

function makeActor(overrides = {}, items = [], effects = []) {
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    chars[k] = { base: 40, advance: 0, improvement: "none", supernatural: 0, total: 40, bonus: 4 };
  }
  const actor = {
    id: "w2-actor",
    uuid: "Actor.w2-actor",
    name: "Сестра Канонисса",
    type: "character",
    isOwner: true,
    items,
    effects,
    flags: { "warhammer-dbc": {} },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags[ns] ??= {};
      this.flags[ns][key] = val;
    },
    async unsetFlag(ns, key) {
      if (this.flags?.[ns]) delete this.flags[ns][key];
    },
    async deleteEmbeddedDocuments(type, ids = []) {
      if (type === "ActiveEffect") {
        this.effects = this.effects.filter(e => !ids.includes(e.id));
      }
    },
    async update(patch = {}) {
      for (const [k, v] of Object.entries(patch)) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return this;
    },
    system: {
      race: "human",
      alignment: "loyalist",
      characteristics: chars,
      wounds: { value: 6, max: 15, critical: 0, base: 15 },
      fatigue: { value: 0, max: 8 },
      corruption: { value: 0 },
      insanity: { value: 0 },
      size: 0,
      conditions: {},
      psyker: { rating: 0, class: "bound", sustain: 0 },
      skills: {},
      groupSkills: {},
      imperialFaith: { traditionKey: "martyrdom", patronSaint: "" },
      ...overrides
    }
  };
  return actor;
}

test("Spirit Of The Martyr: clamps wounds at 0 (blocks crit), bypassed by Tainted, and applies +3 Fatigue on round-end expiry", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const prevRoll = globalThis.Roll;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, applyRollMode: (d) => d, getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "" }) };
  globalThis.game = { settings: { get: () => "publicroll" } };
  globalThis.Roll = class { constructor(f) { this.formula = f; this.total = 5; } async evaluate() { return this; } async render() { return ""; } };
  try {
    const spec = getFaithMiracleSpec("Spirit Of The Martyr");
    const aeData = buildMiracleActiveEffectData({ id: "mir-1", name: "Spirit Of The Martyr / Дух Мученика" }, spec, { casterId: "c1", casterName: "C", durationRounds: 2 });
    const martyrAe = {
      id: "ae-martyr",
      ...aeData,
      disabled: false,
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
      async delete() { actor.effects = actor.effects.filter(e => e.id !== this.id); }
    };
    const actor = makeActor({ wounds: { value: 5, max: 15, critical: 0, base: 15 } }, [], [martyrAe]);
    prepareCharacterData(actor);

    // 1) Huge non-tainted hit (raw 30 vs T.b 4 → 26 net > 5 wounds) → clamped at 0 wounds, 0 critical!
    await applyDamageToActor(actor, { rawDamage: 30, penetration: 0, damageType: "impact", hitLocation: "Торс" });
    assert.equal(actor.system.wounds.value, 0);
    assert.equal(actor.system.wounds.critical, 0);
    assert.equal(actor.getFlag("warhammer-dbc", "tookUnsoakedCombatDamage"), true, "Культ Мученичества flag set on unsoaked damage");

    // 2) Tainted hit bypasses Spirit Of The Martyr → deals critical damage!
    await applyDamageToActor(actor, { rawDamage: 10, penetration: 0, damageType: "impact", hitLocation: "Торс", tainted: true });
    assert.ok(actor.system.wounds.critical > 0, "Tainted weapon must bypass Spirit Of The Martyr");

    // 3) End of turn tick: 2 → 1 → 0 deletes AE and applies +3 unignorable Fatigue
    const fatBeforeExpiry = actor.system.fatigue.value;
    await endOfTurn(actor);
    assert.equal(actor.effects.length, 1);
    assert.equal(martyrAe.getFlag("warhammer-dbc", "faithMiracle").roundsLeft, 1);
    await endOfTurn(actor);
    assert.equal(actor.effects.length, 0, "Spirit Of The Martyr AE expired and deleted");
    assert.equal(actor.system.fatigue.value, fatBeforeExpiry + 3, "+3 Fatigue applied on expiration");
    assert.equal(actor.getFlag("warhammer-dbc", "martyrFatigueLock"), true);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
    globalThis.Roll = prevRoll;
  }
});

test("The Emperor's Grace: one-time fatal-blow save turns lethal hit into miss and consumes protection", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, applyRollMode: (d) => d, getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "" }) };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const spec = getFaithMiracleSpec("The Emperor's Grace");
    const aeData = buildMiracleActiveEffectData({ id: "mir-g", name: "The Emperor's Grace / Милость Императора" }, spec, { casterId: "c1", casterName: "C" });
    const graceAe = {
      id: "ae-grace",
      ...aeData,
      disabled: false,
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; }
    };
    const actor = makeActor({ wounds: { value: 2, max: 15, critical: 8, base: 15 } }, [], [graceAe]);
    prepareCharacterData(actor);

    // Lethal critical hit (overflow takes critical to 15+ → lethal crit!)
    await applyDamageToActor(actor, { rawDamage: 25, penetration: 0, damageType: "rending", hitLocation: "Голова" });
    assert.equal(actor.system.wounds.value, 2, "Wounds restored on Emperor's Grace fatal save");
    assert.equal(actor.system.wounds.critical, 8, "Critical restored on Emperor's Grace fatal save");
    assert.equal(graceAe.getFlag("warhammer-dbc", "faithMiracle").graceFatalSaveUsed, true);
    assert.ok(msgs[0].content.includes("Милость Императора"));
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("Endless Crusade: ignores first 2 Fatigue levels in evaluateFatiguePenalty, unless martyrFatigueLock is set", () => {
  const spec = getFaithMiracleSpec("Endless Crusade");
  const aeData = buildMiracleActiveEffectData({ id: "mir-ec", name: "Endless Crusade / Бесконечный Крестовый Поход" }, spec, { casterId: "c1", casterName: "C" });
  const ecAe = { id: "ae-ec", ...aeData, disabled: false, getFlag(ns, k) { return this.flags?.[ns]?.[k]; } };
  const actor = makeActor({ fatigue: { value: 2, max: 8 } }, [], [ecAe]);

  const res2 = evaluateFatiguePenalty(actor, "ws");
  assert.equal(res2.penalty, 0, "Endless Crusade ignores first 2 levels of Fatigue");

  actor.system.fatigue.value = 3;
  const res3 = evaluateFatiguePenalty(actor, "ws");
  assert.equal(res3.penalty, -10, "Fatigue 3 still penalizes even under Endless Crusade");

  actor.system.fatigue.value = 2;
  actor.flags["warhammer-dbc"].martyrFatigueLock = true;
  const resLocked = evaluateFatiguePenalty(actor, "ws");
  assert.equal(resLocked.penalty, -10, "Spirit of the Martyr fatigue cannot be ignored by Miracles");
});

test("active-buffs: Faith AEs show 'Вера' badge, plus sustainedMiracle & activePrayer show 1-click stop rows", () => {
  const spec = getFaithMiracleSpec("Light Of The Emperor");
  const aeData = buildMiracleActiveEffectData({ id: "mir-l", name: "Light Of The Emperor / Свет Императора" }, spec, { casterId: "c1", casterName: "C" });
  const ef = { id: "ae-l", ...aeData, disabled: false, getFlag(ns, k) { return this.flags?.[ns]?.[k]; } };
  const actor = makeActor({}, [{ id: "pr-1", name: "Литания Ненависти", type: "talent", system: {} }], [ef]);
  actor.flags["warhammer-dbc"].sustainedMiracle = { id: "mir-l", name: "Light Of The Emperor / Свет Императора" };
  actor.flags["warhammer-dbc"].activePrayer = { id: "pr-1", rounds: 3, allies: 4, effectBonus: 15 };

  const desc = describeActiveEffect(ef, actor);
  assert.equal(desc.sourceKind, "faith");
  assert.equal(desc.sourceLabel, "Вера");

  const ctx = {};
  applyActiveBuffsContext(ctx, actor, actor.system, actor.items);
  assert.ok(ctx.mechanicalStatesList.some(s => s.kind === "stopMiracle"));
  const prRow = ctx.mechanicalStatesList.find(s => s.kind === "stopPrayer");
  assert.ok(prRow);
  assert.equal(prRow.durationLabel, "3 р.");
});
