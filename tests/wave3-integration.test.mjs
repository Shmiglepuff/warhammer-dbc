// tests/wave3-integration.test.mjs
// Интеграционные тесты Волны 3: сквозное подключение 3A (архетипы/полки/ордена/ордосы),
// 3B (61 новый талант + healing/saint/psy-rules/defense) и 3C (27 боевых/фракционных черт)
// в talent-mechanics, modifiers, fatigue, target-modifiers, profile, absorption, apply-character, psy-rules, active-buffs.

import test from "node:test";
import assert from "node:assert/strict";

import { TALENT_MECH, talentTestMods, talentAttackContext } from "../module/constants/talent-mechanics.mjs";
import { collectCharacterModifiers } from "../module/data/derived/character/modifiers.mjs";
import { evaluateFatiguePenalty } from "../module/helpers/fatigue.mjs";
import { computeTargetAttackModifiers } from "../module/combat/target-modifiers.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { computePsyManifestPlan } from "../module/sheets/character/psy-rules.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";

function makeActor({
  name = "Test",
  type = "character",
  race = "human",
  archetype = "",
  archetypeKey = "",
  regiment = "",
  order = "",
  ordo = "",
  items = [],
  flags = {},
  chars = {},
  wounds = { value: 20, max: 20, critical: 0 },
  fatigue = { value: 0 },
  psyker = { rating: 4, currentRating: 4, class: "bound", sustain: 0 },
  corruption = { value: 0 },
  conditions = {}
} = {}) {
  const defaultChars = {
    ws: { total: 40, base: 40, bonus: 4 },
    bs: { total: 40, base: 40, bonus: 4 },
    s:  { total: 40, base: 40, bonus: 4 },
    t:  { total: 40, base: 40, bonus: 4 },
    ag: { total: 40, base: 40, bonus: 4 },
    int:{ total: 40, base: 40, bonus: 4 },
    per:{ total: 40, base: 40, bonus: 4 },
    wp: { total: 40, base: 40, bonus: 4 },
    fel:{ total: 40, base: 40, bonus: 4 },
    inf:{ total: 30, base: 30, bonus: 3 }
  };
  const mergedChars = {};
  for (const [k, v] of Object.entries(defaultChars)) {
    mergedChars[k] = { ...v, ...(chars[k] || {}) };
  }
  const flagBag = { "warhammer-dbc": { ...flags } };
  const actor = {
    id: `act-${name}`,
    uuid: `Actor.act-${name}`,
    name,
    type,
    isOwner: true,
    items,
    effects: [],
    flags: flagBag,
    system: {
      race,
      isPsyker: psyker.rating > 0,
      bio: { archetype, archetypeKey, regiment, order, ordo },
      characteristics: mergedChars,
      wounds: { ...wounds },
      fatigue: { ...fatigue },
      psyker: { ...psyker },
      corruption: { ...corruption },
      conditions: { ...conditions },
      absorption: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, toughnessBonus: mergedChars.t.bonus },
      meleeStance: "standard"
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags ??= {};
      this.flags[ns] ??= {};
      this.flags[ns][key] = val;
    },
    async update(patch) {
      for (const [path, val] of Object.entries(patch || {})) {
        const parts = path.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = val;
      }
    }
  };
  return actor;
}

test("Wave 3 merge: TALENT_MECH includes Wave 3 talents, archetypeTestMods & combatTraitTestMods", () => {
  assert.ok(TALENT_MECH["Tank Hunter"], "Tank Hunter merged into TALENT_MECH");
  assert.ok(TALENT_MECH["Eye of the Gods"], "Eye of the Gods merged into TALENT_MECH");
  assert.ok(TALENT_MECH["Cybernetic Rebirth"], "Cybernetic Rebirth merged into TALENT_MECH");

  const actor = makeActor({
    archetype: "Тактический Десантник",
    flags: { codexDoctrine: "assault" },
    items: [
      { id: "t1", type: "trait", name: "Incorporeal / Бесплотный", system: {} },
      { id: "t2", type: "trait", name: "Sturdy / Устойчивый", system: {} },
      { id: "t3", type: "talent", name: "Tank Hunter / Охотник на Танки", system: {} }
    ]
  });

  const stealthMods = talentTestMods(actor, { skillKey: "stealth" });
  assert.ok(stealthMods.some(m => m.key === "ct#incorporeal#stealth" && m.mod === 30 && m.auto), "Incorporeal +30 Stealth wired");

  const wsMods = talentTestMods(actor, { charKey: "ws" });
  assert.ok(wsMods.some(m => m.key === "arch#tacticalMarine#assault" && m.mod === 10), "Tactical Marine Assault Doctrine +10 WS wired");

  const atkCtx = talentAttackContext(actor, { name: "Цепной меч", system: { weaponClass: "melee", weaponType: "chain" } }, { isMelee: true });
  assert.ok(atkCtx.hit.some(h => h.key === "arch#hitMod" && h.mod === 10 && h.auto), "archetypeAttackMods hitMod wired into talentAttackContext");
});

test("Wave 3 modifiers.mjs: archetypePassives, Cybernetic Rebirth Machine(2), Calibration & Cult Ambush", () => {
  const actor = makeActor({
    archetype: "Тактический Десантник",
    flags: { codexDoctrine: "devastator" },
    items: [
      { id: "tal1", type: "talent", name: "Cybernetic Rebirth / Кибернетическое Перерождение", system: {} },
      { id: "tal2", type: "talent", name: "Cyber-Mantle Calibration / Калибровка Кибер-Мантии", system: {} },
      { id: "tal3", type: "talent", name: "Cyber-Mantle Calibration / Калибровка Кибер-Мантии", system: {} },
      { id: "tr1", type: "trait", name: "Cult Ambush / Засада Культа", system: {} }
    ]
  });
  const ctx = {
    actor,
    system: actor.system,
    actorType: "character",
    items: actor.items,
    itemsById: new Map(actor.items.map(i => [i.id, i])),
    buckets: { trait: actor.items.filter(i => i.type === "trait"), talent: actor.items.filter(i => i.type === "talent"), installedImplants: [], equippedArmor: [], disease: [] },
    chars: actor.system.characteristics,
    drugCharMods: {},
    psyBasePR: 0,
    psyScaleCurPR: 0,
    preCharBonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 4, fel: 4 }
  };

  collectCharacterModifiers(ctx);
  assert.equal(actor.system.archetypePassives.codexDoctrine, "devastator");
  assert.equal(actor.system.wave3Talents.machine, 2);
  assert.equal(actor.system.mechadendriteLimitBonus, 2);
  assert.equal(ctx.traitArmorLoc.body, 2, "Cybernetic Rebirth Machine(2) contributes 2 AP to locations");
  assert.equal(actor.system.combatTraits.cultAmbush, true);
  assert.ok(ctx.traitInitMod >= 2, "Cult Ambush grants +2 Initiative in round 0/1");
});

test("Wave 3 fatigue.mjs: Disgustingly Resilient ignores first 2 Fatigue levels", () => {
  const nurgle = makeActor({
    fatigue: { value: 2 },
    items: [{ id: "tr1", type: "trait", name: "Disgustingly Resilient / Отвратительно Живучий", system: {} }]
  });
  const r2 = evaluateFatiguePenalty(nurgle, "ws");
  assert.equal(r2.penalty, 0);
  assert.equal(r2.suppressed, true);

  nurgle.system.fatigue.value = 3;
  const r3 = evaluateFatiguePenalty(nurgle, "ws");
  assert.equal(r3.penalty, -10);
});

test("Wave 3 target-modifiers.mjs: Cloud of Flies, Chameleonic Skin & Spore Cloud wired into ranged attack mods", () => {
  const target = makeActor({
    items: [
      { id: "tr1", type: "trait", name: "Cloud of Flies / Облако Мух", system: {} },
      { id: "tr2", type: "trait", name: "Chameleonic Skin / Хамелеоновая Кожа", system: {} },
      { id: "tr3", type: "trait", name: "Spore Cloud / Облако Спор", system: {} }
    ]
  });
  const farMods = computeTargetAttackModifiers(target, { isMelee: false, distanceM: 20 });
  assert.equal(farMods.ctRangedMod, -50, "Cloud of Flies (−20 >10m) + Chameleonic Skin (−20 >15m) + Spore Cloud (−10) = −50");
  assert.equal(farMods.totalMod, -50);

  const meleeMods = computeTargetAttackModifiers(target, { isMelee: true, distanceM: 1 });
  assert.equal(meleeMods.ctRangedMod, 0, "Ranged target penalties do not apply in melee");
});

test("Wave 3 profile.mjs: Kabalite Reliable Soldier wires +2 Dmg, +1 Pen, +1 Reliability into attack profile", () => {
  const kabalite = makeActor({
    race: "drukhari",
    archetype: "Кабалит",
    flags: { kabaliteWeaponTypes: ["splinter"] }
  });
  const rifle = {
    id: "w1",
    name: "Осколочная Винтовка",
    type: "weapon",
    system: { weaponClass: "basic", weaponType: "splinter", damage: "1d10+2", damageType: "rending", penetration: 3, weaponProps: [] }
  };
  const prof = buildAttackProfile(kabalite, rifle, "single", {});
  assert.equal(prof.tfx.dmg, 2);
  assert.equal(prof.tfx.pen, 1);
  assert.equal(prof.tfx.reliability, 1);
  assert.equal(prof.wp.reliabilityScore, 1);
});

test("Wave 3 psy-rules.mjs: Blunted, Shadow in the Warp & Grey Knight Aegis apply in computePsyManifestPlan", () => {
  const psyker = makeActor({
    name: "Psyker",
    chars: { wp: { total: 50, base: 50, bonus: 5 } },
    psyker: { rating: 4, currentRating: 4, class: "bound", sustain: 0 }
  });
  const power = {
    id: "p1",
    name: "Божественная Кара",
    type: "psychicPower",
    system: { discipline: "telekinesis", testMod: 0, prRequired: 1 }
  };
  const gkBlunted = makeActor({
    name: "GK",
    archetype: "Серый Рыцарь",
    items: [
      { id: "b1", type: "trait", name: "Blunted (2) / Притуплённый (2)", system: { rating: 2 } },
      { id: "s1", type: "trait", name: "Shadow in the Warp / Тень в Варпе", system: {} }
    ]
  });
  const basePlan = computePsyManifestPlan(psyker, power, { mPR: 2, mode: "normal" });
  const vsTargetPlan = computePsyManifestPlan(psyker, power, { mPR: 2, mode: "normal", targetActor: gkBlunted });
  assert.ok(vsTargetPlan.threshold < basePlan.threshold, "Blunted + Shadow + Aegis reduce manifest threshold");
  assert.equal(vsTargetPlan.phenMod - basePlan.phenMod, 20, "Shadow in the Warp adds +20 Phenomena");
  assert.ok(vsTargetPlan.ctPsyDef.notes.length >= 2);
});

test("Wave 3 apply-character.mjs: Eye of the Gods 10 wounds/round cap, Swarm crit immunity & Acid Blood button", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.ChatMessage = {
    create: async (d) => { messages.push(d); return d; },
    getSpeaker: () => ({ alias: "Test" })
  };
  globalThis.Roll = class FakeRoll {
    constructor(f) { this.formula = f; this.total = 5; }
    async evaluate() { return this; }
  };
  globalThis.game = { combat: { round: 3 }, settings: { get: () => true } };

  try {
    // 1. Eye of the Gods caps round wound loss at 10 across multiple hits
    const champ = makeActor({
      name: "Champion",
      wounds: { value: 25, max: 25, critical: 0 },
      items: [{ id: "eog", type: "talent", name: "Eye of the Gods / Взор Богов", system: {} }]
    });
    const res1 = await applyDamageToActor(champ, { rawDamage: 11, penetration: 0, damageType: "impact", hitLocation: "Торс", rearAttack: false });
    // rawDamage 11 - T.b 4 = 7 net
    assert.equal(res1.woundsAfter, 18);
    assert.equal(champ.flags["warhammer-dbc"].eyeOfTheGodsRound.lost, 7);

    const res2 = await applyDamageToActor(champ, { rawDamage: 12, penetration: 0, damageType: "impact", hitLocation: "Торс", rearAttack: false });
    // rawDamage 12 - T.b 4 = 8 net, capped to remaining 3!
    assert.equal(res2.woundsAfter, 15, "Eye of the Gods capped 2nd hit to remaining 3 wounds (total 10 in round 3)");
    assert.equal(champ.flags["warhammer-dbc"].eyeOfTheGodsRound.lost, 10);

    // 2. Acid Blood renders interactive splash button on unsoaked melee hit
    const tyranid = makeActor({
      name: "Warrior",
      wounds: { value: 20, max: 20, critical: 0 },
      items: [{ id: "ab", type: "trait", name: "Acid Blood (3) / Кислотная Кровь (3)", system: { rating: 3 } }]
    });
    await applyDamageToActor(tyranid, { rawDamage: 10, penetration: 0, damageType: "rending", hitLocation: "Торс", isMelee: true, rearAttack: false });
    const lastHtml = messages[messages.length - 1]?.content || "";
    assert.ok(lastHtml.includes("wh-acid-blood-btn"), "Acid Blood splash button rendered in damage card");
    assert.ok(lastHtml.includes('data-rating="3"'), "Acid Blood button carries rating=3");

    // 3. Swarm suppresses normal critical effect
    const swarm = makeActor({
      name: "Rippers",
      wounds: { value: 2, max: 10, critical: 0 },
      items: [{ id: "sw", type: "trait", name: "Swarm / Рой", system: {} }]
    });
    await applyDamageToActor(swarm, { rawDamage: 16, penetration: 0, damageType: "rending", hitLocation: "Торс", rearAttack: false });
    const swarmHtml = messages[messages.length - 1]?.content || "";
    assert.ok(swarmHtml.includes("иммунитет к обычным критическим эффектам"), "Swarm suppresses normal critical effects");
    assert.ok(!swarmHtml.includes("roll-crit-effect"), "No normal critical effect text rendered for Swarm");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
  }
});

test("Wave 3 active-buffs.mjs: Tactical Marine Codex Doctrine pill & Phase trait toggle pill", () => {
  const marine = makeActor({
    archetype: "Тактический Десантник",
    flags: { codexDoctrine: "tactical" }
  });
  marine.system.archetypePassives = {
    archetypes: [{ id: "tacticalMarine" }],
    codexDoctrine: "tactical"
  };
  marine.system.combatTraits = { hasPhase: true, hasIncorporealTrait: false, phasedActive: true };
  const ctx = {};
  applyActiveBuffsContext(ctx, marine, marine.system, marine.items);
  const doctrinePill = ctx.mechanicalStatesList.find(s => s.kind === "cycleCodexDoctrine");
  const phasePill = ctx.mechanicalStatesList.find(s => s.kind === "phaseOff");
  assert.ok(doctrinePill, "Tactical Marine gets 1-click Codex Doctrine pill");
  assert.ok(doctrinePill.name.includes("Тактика"));
  assert.ok(phasePill, "Phase actor gets 1-click Phase toggle pill");
});
