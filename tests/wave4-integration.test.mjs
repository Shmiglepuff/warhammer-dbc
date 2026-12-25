// tests/wave4-integration.test.mjs
// Интеграционные тесты Волны 4: сквозное подключение 4A (Corrosive/Crippling/Piercing/Wraithbone/Hard),
// 4B (Grapple/Knockdown/Disarm/Feint/Press/Overwatch/Shield Bash + defense Feint block) и
// 4C (10 Warrior Aspects + War Mask + Logis-Data + 169 Tech-Miracles) во все ядровые модули.

import test from "node:test";
import assert from "node:assert/strict";

import { applyDamageToActor } from "../module/combat/damage/apply-character.mjs";
import { prepareArmorAbsorption } from "../module/data/derived/character/armor-absorption.mjs";
import { collectCharacterModifiers } from "../module/data/derived/character/modifiers.mjs";
import { _performDodge, _performParry } from "../module/combat/defense.mjs";
import { resolveManeuverOpposed, activateOverwatch } from "../module/combat/maneuver-opposed.mjs";
import { talentTestMods, talentAttackContext } from "../module/constants/talent-mechanics.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";
import { endOfTurn, startOfTurn } from "../module/combat/turn-effects.mjs";

function makeActor({
  name = "Test",
  race = "human",
  items = [],
  flags = {},
  wounds = { value: 20, max: 20, critical: 0 },
  conditions = {},
  paths = null,
  skills = {},
  chars = {}
} = {}) {
  const defaultChars = {
    ws: { total: 45, base: 45, bonus: 4 },
    bs: { total: 45, base: 45, bonus: 4 },
    s:  { total: 40, base: 40, bonus: 4 },
    t:  { total: 40, base: 40, bonus: 4 },
    ag: { total: 45, base: 45, bonus: 4 },
    int:{ total: 45, base: 45, bonus: 4 },
    per:{ total: 40, base: 40, bonus: 4 },
    wp: { total: 45, base: 45, bonus: 4 },
    fel:{ total: 35, base: 35, bonus: 3 },
    inf:{ total: 30, base: 30, bonus: 3 }
  };
  const mergedChars = {};
  for (const [k, v] of Object.entries(defaultChars)) mergedChars[k] = { ...v, ...(chars[k] || {}) };
  const actor = {
    id: `act-${name}`,
    uuid: `Actor.act-${name}`,
    name,
    type: "character",
    isOwner: true,
    items,
    effects: [],
    flags: { "warhammer-dbc": { ...flags } },
    system: {
      race,
      isPsyker: race === "azuriane",
      characteristics: mergedChars,
      skills: { dodge: { rank: "knows" }, parry: { rank: "knows" }, logic: { rank: "veteran" }, ...skills },
      wounds: { ...wounds },
      fatigue: { value: 0 },
      conditions: { ...conditions },
      absorption: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, toughnessBonus: mergedChars.t.bonus },
      meleeStance: "standard",
      ...(paths ? { aeldariPaths: paths } : {})
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags ??= {};
      this.flags[ns] ??= {};
      this.flags[ns][key] = val;
    },
    async unsetFlag(ns, key) {
      if (this.flags?.[ns]) delete this.flags[ns][key];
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

function makeArmor(id, name, system = {}, flags = {}) {
  return {
    id,
    name,
    type: "armor",
    flags: { "warhammer-dbc": { ...flags } },
    system: { equipped: true, head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, properties: [], ...system },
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
}

test("Wave 4A integration: Corrosive degrades AP, spills excess C-damage, Crippling & Piercing apply on hit, Hard overlap warned", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = class { constructor(f) { this.formula = f; this.total = 3; } async evaluate() { return this; } };
  globalThis.game = { combat: { round: 2 }, settings: { get: () => true } };

  try {
    const armor1 = makeArmor("a1", "Карапакс", { body: 6, properties: ["hard", "wraithboneRegen"] });
    const armor2 = makeArmor("a2", "Жёсткий Нагрудник", { body: 3, properties: ["hard"] });
    const actor = makeActor({ name: "Target", race: "azuriane", items: [armor1, armor2] });
    actor.system.absorption.body = 6;

    // Hit with Corrosive (8) against 6 AP primary armor → degrades 6 AP + 2 excess C-damage, plus Crippling (3) & Piercing
    const res = await applyDamageToActor(actor, {
      rawDamage: 14,
      penetration: 0,
      damageType: "rending",
      hitLocation: "Торс",
      corrosiveRating: 8,
      cripplingRating: 3,
      piercing: true,
      weaponName: "Кислотный Шип",
      rearAttack: false
    });
    assert.equal(armor1.flags["warhammer-dbc"].corrosiveDegraded.body, 6, "Primary armor degraded to 0 AP");
    assert.equal(actor.system.conditions.crippling, true, "Crippling condition set");
    assert.equal(actor.flags["warhammer-dbc"].cripplingRating, 3);
    assert.equal(actor.system.conditions.piercing, true, "Piercing condition set");
    assert.ok(res.netDamage >= 6, "Base net damage + corrosive excess applied");

    // armor-absorption.mjs subtracts corroded AP and emits hardOverlapWarning
    const ctx = {
      actor, system: actor.system, items: actor.items,
      buckets: { equippedArmor: [armor1, armor2] },
      chars: actor.system.characteristics,
      traitArmourAll: 0,
      traitArmorLoc: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
      traitTbLoc: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
      diseaseApAllPenalty: 0,
      armorModFxByArmor: new Map(),
      paHistoriesByArmor: new Map(),
      helmetlessEnabled: false,
      armorHaywireReduce: 0,
      armorNoDodge: false
    };
    prepareArmorAbsorption(ctx);
    assert.ok(actor.system.absorption.hardOverlapWarning.length > 0, "Hard armor overlap warning generated");
    assert.equal(actor.system.absorption.body, 7, "Corroded primary armor AP subtracted (3 intact layer AP + 4 T.b = 7, down from 10)");

    // Wraithbone Regeneration repairs corroded AP at endOfTurn for psyker wearer!
    await endOfTurn(actor);
    assert.ok(armor1.flags["warhammer-dbc"].corrosiveDegraded.body < 6, "Wraithbone Regeneration repaired corroded AP at endOfTurn");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
  }
});

test("Wave 4B integration: Feint blocks & consumes defender Dodge/Parry; Overwatch clears next turn", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevUi = globalThis.ui;
  const prevGame = globalThis.game;
  const warns = [];
  globalThis.ChatMessage = { create: async (d) => d, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = class { constructor() { this.total = 90; } async evaluate() { return this; } };
  globalThis.ui = { notifications: { warn: (m) => warns.push(m), info: () => {} } };
  globalThis.game = { combat: { round: 2 }, settings: { get: () => true } };

  try {
    const attacker = makeActor({ name: "Duelist" });
    const defender = makeActor({ name: "Victim" });

    // Attacker wins Feint opposed test (defender rolls 90 = fail vs attacker 2 DoS)
    const feintRes = await resolveManeuverOpposed(
      { maneuver: "feint", attackerUuid: attacker.uuid, attackerDeg: "2", attackerRoll: "20" },
      { defenderActor: defender, attackerActor: attacker, forcedRoll: 90, round: 2, silent: true }
    );
    assert.equal(feintRes.attackerWins, true);
    assert.ok(defender.flags["warhammer-dbc"].feintedAgainst, "feintedAgainst set on defender");

    // Defender tries to Dodge attacker -> blocked & consumed!
    const dodgeRes = await _performDodge(defender, 0, 1, 1, false, { attacker: attacker.uuid });
    assert.equal(dodgeRes.ok, false);
    assert.equal(dodgeRes.blockedByFeint, true);
    assert.equal(defender.flags["warhammer-dbc"].feintedAgainst, undefined, "Feint block consumed after blocking once");

    // Overwatch activates and clears at startOfTurn in round 3
    await activateOverwatch(attacker, { weaponId: "w1", round: 2, silent: true });
    assert.equal(attacker.flags["warhammer-dbc"].overwatch.active, true);
    globalThis.game.combat.round = 3;
    await startOfTurn(attacker);
    assert.equal(attacker.flags["warhammer-dbc"].overwatch, undefined, "Overwatch cleared at start of next round");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.ui = prevUi;
    globalThis.game = prevGame;
  }
});

test("Wave 4C integration: Warrior Aspects, War Mask & Logis-Data wired into talent-mechanics, modifiers, profile & active-buffs", () => {
  const aspectActor = makeActor({
    name: "Banshee",
    race: "azuriane",
    flags: { warMaskActive: true, logisData: { cur: 2, max: 4 } },
    paths: [{ key: "banshee", grade: "next", current: true }],
    items: [
      { id: "tp1", type: "techPower", name: "Logis Input / Ввод Логиса", system: { discipline: "logis" } }
    ]
  });

  const ctx = {
    actor: aspectActor,
    system: aspectActor.system,
    actorType: "character",
    items: aspectActor.items,
    itemsById: new Map(aspectActor.items.map(i => [i.id, i])),
    buckets: { trait: [], talent: [], installedImplants: [], equippedArmor: [], disease: [] },
    chars: aspectActor.system.characteristics,
    drugCharMods: {},
    psyBasePR: 0,
    psyScaleCurPR: 0,
    preCharBonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 4, fel: 3 }
  };
  collectCharacterModifiers(ctx);
  assert.equal(aspectActor.system.warMask?.available, true);
  assert.equal(aspectActor.system.warMask?.active, true);
  assert.equal(aspectActor.system.logisData?.hasLogis, true);
  assert.equal(aspectActor.system.logisData?.cur, 2);

  // War Mask gives -10 Charm outside combat in talentTestMods
  const charmMods = talentTestMods(aspectActor, { skillKey: "charm" });
  assert.ok(charmMods.some(m => m.mod === -10), "War Mask peaceful social -10 wired into talentTestMods");

  // Outcast aiming +1 DoS wired into buildAttackProfile
  const outcastActor = makeActor({
    name: "Ranger",
    race: "azuriane",
    paths: [{ key: "outcast", grade: "next", current: true }]
  });
  const rifle = { id: "r1", name: "Длинная Винтовка", type: "weapon", system: { weaponClass: "basic", weaponType: "laser", damage: "1d10+3", penetration: 2, weaponProps: [] } };
  const prof = buildAttackProfile(outcastActor, rifle, "single", { aimed: true });
  assert.ok(prof.tfx.deg >= 1, "Outcast aimed shot +1 DoS wired into buildAttackProfile");

  // Active-buffs context exposes War Mask pill & Logis-Data tracker pill!
  const buffCtx = {};
  applyActiveBuffsContext(buffCtx, aspectActor, aspectActor.system, aspectActor.items);
  assert.ok(buffCtx.mechanicalStatesList.some(s => s.kind === "warMaskOff"), "War Mask 1-click toggle pill present");
  assert.ok(buffCtx.mechanicalStatesList.some(s => s.kind === "logisInc" && s.altKind === "logisDec"), "Logis-Data +/- pill present");
});
