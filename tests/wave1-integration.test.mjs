import test from "node:test";
import assert from "node:assert/strict";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { talentTestMods } from "../module/constants/talent-mechanics.mjs";
import { formatMutationAutoChips, getMutationSubOptions } from "../module/constants/mutation-effects.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";

function makeBaseActor(overrides = {}, items = []) {
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    chars[k] = { base: 40, advance: 0, improvement: "none", supernatural: 0, total: 40, bonus: 4 };
  }
  const actor = {
    id: "test-actor-1",
    uuid: "Actor.test-actor-1",
    name: "Тестовый Герой",
    type: "character",
    isOwner: true,
    items,
    effects: [],
    flags: { "warhammer-dbc": {} },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags[ns] ??= {};
      this.flags[ns][key] = val;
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
      subrace: "",
      alignment: "heretic",
      characteristics: chars,
      wounds: { value: 15, max: 15, critical: 0, base: 15 },
      fatigue: { value: 0, max: 8 },
      corruption: { value: 30 },
      insanity: { value: 0 },
      size: 0,
      conditions: {},
      psyker: { rating: 0, class: "bound", sustain: 0 },
      skills: {},
      groupSkills: {},
      ...overrides
    }
  };
  return actor;
}

test("modifiers: Тёмная Душа (fearDelta) adds +1 Fear cleanly without double-counting (0→1, 2→3, cap 4)", () => {
  const mut = { id: "m1", name: "Тёмная Душа", type: "mutation", system: { god: "" } };

  const a0 = makeBaseActor({}, [mut]);
  prepareCharacterData(a0);
  assert.equal(a0.system.fearRating, 1, "Fear 0 + Тёмная Душа must be Fear 1, not 2");

  const a2 = makeBaseActor({}, [
    { id: "t1", name: "Fear (2)", type: "trait", system: { rating: 2, effects: { fearRating: 2 } } },
    mut
  ]);
  prepareCharacterData(a2);
  assert.equal(a2.system.fearRating, 3, "Fear 2 + Тёмная Душа must be Fear 3");

  const a4 = makeBaseActor({}, [
    { id: "t2", name: "Fear (4)", type: "trait", system: { rating: 4, effects: { fearRating: 4 } } },
    mut
  ]);
  prepareCharacterData(a4);
  assert.equal(a4.system.fearRating, 4, "Fear 4 + Тёмная Душа must stay capped at 4");
});

test("modifiers: mutation extraReactions does NOT double-count with reactionsMod", () => {
  const mut = {
    id: "m-rx",
    name: "Психореакция",
    type: "mutation",
    system: { effects: { extraReactions: 1, reactionsMod: 1 } }
  };
  const base = makeBaseActor({}, []);
  prepareCharacterData(base);
  const withMut = makeBaseActor({}, [mut]);
  prepareCharacterData(withMut);
  assert.equal(withMut.system.itemReactionsMod, 1, "Mutation with extraReactions: 1 must add exactly +1 reaction, not +2");
  assert.equal(withMut.system.extraReactions, 1);
});

test("modifiers + active-buffs: Псевдо-Демоничество sets daemonicTb without duplicate chip & supports submutation picker", () => {
  const mut = {
    id: "m-pd",
    name: "Псевдо-Демоничество",
    type: "mutation",
    system: { specialization: "Чумонос", god: "" }
  };
  const a = makeBaseActor({}, [mut]);
  prepareCharacterData(a);
  assert.equal(a.system.daemonicTb, 4, "Псевдо-Демоничество (3) + Чумонос (+1) = Daemonic 4");
  assert.equal(a.system.characteristics.t.bonus, 4 + 4, "T.b = base 4 + Daemonic 4 = 8");

  const subInfo = getMutationSubOptions(mut);
  assert.ok(subInfo.subOptions.includes("Чумонос"));
  assert.equal(subInfo.currentSub, "Чумонос");

  const chips = formatMutationAutoChips(mut, a);
  assert.ok(chips.chips.some(c => c.includes("Daemonic +4")));
  assert.ok(!chips.chips.some(c => c.includes("Неест. T")), "Daemonic T.b should not be duplicated as Неест. T");
});

test("talentTestMods bridges mutationTestMods for submutations (Животный Гибрид → Волк)", () => {
  const mut = { id: "m-wolf", name: "Животный Гибрид", type: "mutation", system: { specialization: "Волк" } };
  const a = makeBaseActor({}, [mut]);
  const mods = talentTestMods(a, { skillKey: "awareness", charKey: "per" });
  const wolfMod = mods.find(m => m.mod === 40 && /нюх/i.test(m.label));
  assert.ok(wolfMod, "Expected +40 Awareness (нюх) from Животный Гибрид (Волк)");
});

test("Абсурдно Толстый: mutationAblative absorbs damage before real wounds & surfaces UI controls", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.ChatMessage = { create: async (d) => { messages.push(d); return d; }, applyRollMode: (d) => d };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const gift = { id: "g-fat", name: "Абсурдно Толстый", type: "mutation", system: { god: "nurgle" } };
    const a = makeBaseActor({}, [gift]);
    prepareCharacterData(a);
    assert.equal(a.system.mutationAblativeMax, 10);
    assert.deepEqual(a.system.mutationAblative, { max: 10, used: 0, cur: 10, regen: 1 });

    // Deal 10 raw impact damage against T.b 4 → 6 net damage → absorbed entirely by 10 mutation ablative wounds!
    await applyDamageToActor(a, { rawDamage: 10, penetration: 0, damageType: "impact", hitLocation: "Торс" });
    assert.equal(a.system.wounds.value, 15, "Real wounds untouched when mutation ablative absorbs all 6 net damage");
    assert.equal(a.getFlag("warhammer-dbc", "mutationAblativeUsed"), 6);

    // Recompute derived & inspect active-buffs dual buttons (+1 regen & Полн.)
    prepareCharacterData(a);
    assert.equal(a.system.mutationAblative.cur, 4);
    const ctx = {};
    applyActiveBuffsContext(ctx, a, a.system, a.items);
    const state = ctx.mechanicalStatesList.find(s => s.name === "Мутационный аблатив");
    assert.ok(state, "Mutation ablative state should appear in mechanicalStatesList");
    assert.equal(state.altKind, "mutAblRegen");
    assert.equal(state.kind, "mutAblFull");
    assert.ok(state.tags.includes("Абл. 4/10"));
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("Shadow Field: Best.Q <=40 auto-block, Energy dissipate, Explosive half, 30 AP + 40 ablative, dual UI buttons", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.ChatMessage = { create: async (d) => { messages.push(d); return d; }, applyRollMode: (d) => d };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const sfItem = {
      id: "sf-1",
      name: "Shadow Field / Теневое Поле",
      type: "gear",
      flags: { "warhammer-dbc": {} },
      getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
      async setFlag(ns, k, v) { this.flags[ns] ??= {}; this.flags[ns][k] = v; },
      system: { equipped: true, worn: "пояс", quality: "best" }
    };
    const a = makeBaseActor({}, [sfItem]);
    prepareCharacterData(a);
    assert.equal(a.system.shadowField.active, true);
    assert.equal(a.system.shadowField.ablativeCur, 40);

    // 1) Best.Q natural roll <= 40 auto-blocks without touching ablative
    const rBest = await applyDamageToActor(a, { rawDamage: 50, penetration: 10, damageType: "rending", naturalRoll: 32 });
    assert.equal(rBest.blocked, true);
    assert.equal(rBest.shadowField, true);
    assert.equal(sfItem.getFlag("warhammer-dbc", "shadowFieldAblative"), undefined);

    // 2) Energy hit completely dissipated
    const rEnergy = await applyDamageToActor(a, { rawDamage: 40, penetration: 10, damageType: "energy", naturalRoll: 55 });
    assert.equal(rEnergy.blocked, true);
    assert.equal(rEnergy.shadowField, true);

    // 3) Heavy non-energy hit: raw 45, Pen 5 → AP eff 25 → overflow 20 → ablative 40 → 20
    const rPhys = await applyDamageToActor(a, { rawDamage: 45, penetration: 5, damageType: "rending", naturalRoll: 55 });
    assert.equal(rPhys.blocked, true);
    assert.equal(rPhys.shadowFieldAblative, 20);

    // 4) Recompute & verify active-buffs shows BOTH Repair and Off buttons!
    prepareCharacterData(a);
    const ctx = {};
    applyActiveBuffsContext(ctx, a, a.system, a.items);
    const sfState = ctx.mechanicalStatesList.find(s => s.itemId === "sf-1");
    assert.ok(sfState);
    assert.equal(sfState.altKind, "shadowFieldRepair");
    assert.equal(sfState.kind, "shadowFieldOff");
    assert.ok(sfState.tags.includes("Абл. 20/40"));

    // 5) Toggle Shadow Field OFF via flag → does NOT block hits & Buffs Strip offers 1-click "Вкл"
    await sfItem.setFlag("warhammer-dbc", "shadowFieldActive", false);
    prepareCharacterData(a);
    assert.equal(a.system.shadowField.active, false);
    const ctxOff = {};
    applyActiveBuffsContext(ctxOff, a, a.system, a.items);
    const sfOff = ctxOff.mechanicalStatesList.find(s => s.itemId === "sf-1");
    assert.equal(sfOff.kind, "shadowFieldOn");
    assert.equal(sfOff.inactive, true);
    const rOff = await applyDamageToActor(a, { rawDamage: 12, penetration: 0, damageType: "energy", naturalRoll: 15 });
    assert.equal(rOff.blocked, false, "Disabled Shadow Field must NOT intercept hits");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("Splinter Cascade + dmgFromDataset: dataset parses naturalRoll/isSplinter/toxicRating & card emits 1-click button", async () => {
  const parsed = dmgFromDataset({ damage: "14", penetration: "2", naturalRoll: "28", isSplinter: "1", toxicRating: "4" });
  assert.equal(parsed.naturalRoll, 28);
  assert.equal(parsed.isSplinter, true);
  assert.equal(parsed.toxicRating, 4);

  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.ChatMessage = { create: async (d) => { messages.push(d); return d; }, applyRollMode: (d) => d };
  globalThis.game = { settings: { get: () => "publicroll" } };
  try {
    const a = makeBaseActor({ conditions: { poisoned: false } }, []);
    prepareCharacterData(a);
    // 1st Splinter hit sets splinterToxicRating = 4
    await applyDamageToActor(a, { rawDamage: 10, penetration: 2, damageType: "rending", isSplinter: true, toxicRating: 4, weaponName: "Осколочная винтовка" });
    assert.equal(a.getFlag("warhammer-dbc", "splinterToxicRating"), 4);
    assert.ok(!messages[0].content.includes("Каскад яда: тест"), "1st hit on unpoisoned target must not trigger Cascade");

    // 2nd Splinter hit triggers Cascade (Toxic ceil(4/2)=2 → T-20 → 2d10 C) with clickable .wh-wprop-apply-btn
    await applyDamageToActor(a, { rawDamage: 10, penetration: 2, damageType: "rending", isSplinter: true, toxicRating: 4, weaponName: "Осколочная винтовка" });
    assert.ok(messages[1].content.includes("wh-wprop-apply-btn"), "2nd Splinter hit must emit clickable Cascade button");
    assert.ok(messages[1].content.includes("data-wp-test-mod=\"-20\""));
    assert.ok(messages[1].content.includes("data-wp-damage=\"2d10\""));
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("modifiers: natural Pariah subrace sets system.isBlank = true", () => {
  const a = makeBaseActor({ subrace: "pariah" }, []);
  prepareCharacterData(a);
  assert.equal(a.system.isBlank, true);
});
