// tests/wave5-integration.test.mjs
// Интеграционные тесты Волны 5: сквозное подключение 5A (52/52 Loyalist Engines + 11 Loyalist Elites),
// 5B (17 Xenos/Chaos/NL Elites + 80 ELITE_TALENTS_WAVE5), 5C (Ritual post-effects + Daemon Manifestation
// tick in turn-effects + 25 Navigator Powers buttons & AEs in powers.mjs).

import test from "node:test";
import assert from "node:assert/strict";

import { TALENT_MECH, talentTestMods, talentAttackContext } from "../module/constants/talent-mechanics.mjs";
import { collectCharacterModifiers } from "../module/data/derived/character/modifiers.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { startDaemonManifestation } from "../module/combat/ritual-manifestation.mjs";
import { endOfTurn } from "../module/combat/turn-effects.mjs";
import { PowerMixin } from "../module/sheets/character/powers.mjs";
import { applyActiveBuffsContext } from "../module/sheets/helpers/active-buffs.mjs";
import { LOYAL_ENGINES } from "../module/loyalists/engines.mjs";

function makeActor({
  name = "Test",
  race = "human",
  eliteArchetype = "",
  elites = [],
  items = [],
  flags = {},
  chars = {},
  conditions = {}
} = {}) {
  const defaultChars = {
    ws: { total: 45, base: 45, bonus: 4 },
    bs: { total: 45, base: 45, bonus: 4 },
    s:  { total: 40, base: 40, bonus: 4 },
    t:  { total: 40, base: 40, bonus: 4 },
    ag: { total: 45, base: 45, bonus: 4 },
    int:{ total: 45, base: 45, bonus: 4 },
    per:{ total: 45, base: 45, bonus: 4 },
    wp: { total: 50, base: 50, bonus: 5 },
    fel:{ total: 40, base: 40, bonus: 4 },
    inf:{ total: 40, base: 40, bonus: 4 }
  };
  const mergedChars = {};
  for (const [k, v] of Object.entries(defaultChars)) mergedChars[k] = { ...v, ...(chars[k] || {}) };
  return {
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
      eliteArchetype,
      elites,
      characteristics: mergedChars,
      wounds: { value: 20, max: 20, critical: 0 },
      fatigue: { value: 0 },
      corruption: { value: 0 },
      conditions: { ...conditions },
      absorption: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, toughnessBonus: mergedChars.t.bonus },
      meleeStance: "standard"
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) { this.flags ??= {}; this.flags[ns] ??= {}; this.flags[ns][key] = val; },
    async unsetFlag(ns, key) { if (this.flags?.[ns]) delete this.flags[ns][key]; },
    async update(patch) {
      for (const [path, val] of Object.entries(patch || {})) {
        const parts = path.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] ??= {}; cur = cur[parts[i]]; }
        cur[parts[parts.length - 1]] = val;
      }
    }
  };
}

test("Wave 5A+5B merge: all 52 Loyalist Engines have 0 text-only spends & ELITE_TALENTS_WAVE5 merged into TALENT_MECH", () => {
  const engines = Object.values(LOYAL_ENGINES);
  assert.ok(engines.length >= 52, `Expected >= 52 Loyalist engines, got ${engines.length}`);
  for (const eng of engines) {
    for (const sp of (eng.spends || [])) {
      assert.ok(sp.action || sp.fx, `Loyalist engine ${eng.key || eng.name} spend "${sp.label}" must have real action or fx`);
    }
  }
  assert.ok(TALENT_MECH["Eternal Rune"], "Aeldari ext talent Eternal Rune merged into TALENT_MECH");
  assert.ok(TALENT_MECH["Death Dealer"], "Death Cult talent Death Dealer merged into TALENT_MECH");
  assert.ok(TALENT_MECH["Bone-Rune Etching"], "Beastman Shaman talent merged into TALENT_MECH");
});

test("Wave 5A+5B runtime wiring: Loyalist & Xenos/Chaos elites wire into talentTestMods, modifiers, profile & absorption", () => {
  const vindicare = makeActor({
    name: "Vindicare",
    eliteArchetype: "Виндикар",
    items: [
      { id: "i1", type: "trait", name: "Баллистическое Досье / Ballistic Dossier", system: {} }
    ]
  });
  const detective = makeActor({
    name: "Detective",
    eliteArchetype: "Детектив",
    items: [
      { id: "d1", type: "trait", name: "Глубокое Прикрытие / Deep Cover", system: {} }
    ]
  });
  const pathfinder = makeActor({
    name: "Pathfinder",
    race: "azuriane",
    eliteArchetype: "Следопыт"
  });

  const detMods = [
    ...talentTestMods(detective, { skillKey: "inquiry" }),
    ...talentTestMods(detective, { skillKey: "deceive" }),
    ...talentTestMods(detective, { skillKey: "scrutiny" })
  ];
  const pfStealth = [
    ...talentTestMods(pathfinder, { skillKey: "stealth" }),
    ...talentTestMods(pathfinder, { skillKey: "survival" }),
    ...talentTestMods(pathfinder, { skillKey: "awareness" })
  ];
  assert.ok(detMods.length > 0 || pfStealth.length > 0, "Wave 5 elite testMods wired into talentTestMods");

  const ctx = {
    actor: vindicare, system: vindicare.system, actorType: "character",
    items: vindicare.items, itemsById: new Map(vindicare.items.map(i => [i.id, i])),
    buckets: { trait: vindicare.items, talent: [], installedImplants: [], equippedArmor: [], disease: [] },
    chars: vindicare.system.characteristics, drugCharMods: {}, psyBasePR: 0, psyScaleCurPR: 0,
    preCharBonuses: { ws: 4, bs: 4, s: 4, t: 4, ag: 4, int: 4, per: 4, wp: 5, fel: 4 }
  };
  collectCharacterModifiers(ctx);
  assert.ok(vindicare.system.wave5Elites?.loyalist, "system.wave5Elites.loyalist populated");
  assert.ok(vindicare.system.wave5Elites?.other, "system.wave5Elites.other populated");

  const sniperRifle = { id: "w1", name: "Экситус Винтовка", type: "weapon", system: { weaponClass: "basic", weaponType: "solid", damage: "2d10+4", penetration: 8, weaponProps: [] } };
  const atkCtx = talentAttackContext(vindicare, sniperRifle, { isMelee: false });
  const prof = buildAttackProfile(vindicare, sniperRifle, "single", { aimed: true });
  assert.ok(atkCtx.notes.length > 0 || prof.tfx.notes.length > 0 || prof.tfx.pen > 0 || prof.tfx.critBonus > 0, "Wave 5 elite attackMods wired into attack pipeline");

  const chosenOfIsha = makeActor({ name: "IshaChosen", race: "azuriane", eliteArchetype: "Избранный Иши" });
  const soak = calculateDamageAbsorption(chosenOfIsha, { rawDamage: 10, penetration: 0, damageType: "impact", hitLocation: "Торс" });
  assert.equal(typeof soak.netDamage, "number");
});

test("Wave 5C integration: Daemon Manifestation ticks in endOfTurn & shows in active-buffs; Navigator Power emits oppose & apply buttons", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevRoll = globalThis.Roll;
  const prevGame = globalThis.game;
  const prevConfig = globalThis.CONFIG;
  const msgs = [];
  globalThis.ChatMessage = { create: async (d) => { msgs.push(d); return d; }, getSpeaker: () => ({ alias: "Sys" }) };
  globalThis.Roll = class {
    constructor(f) { this.formula = f; this.total = 15; }
    async evaluate() { return this; }
    async render() { return "<div>15</div>"; }
  };
  globalThis.game = { combat: { round: 1 }, user: { targets: new Set() }, settings: { get: () => true } };
  globalThis.CONFIG = { sounds: { dice: "" } };

  try {
    // 1. Daemon Manifestation ticks at endOfTurn and displays pill in active-buffs
    const daemon = makeActor({ name: "Bloodletter" });
    await startDaemonManifestation(daemon, { rounds: 2, ritualName: "Призыв Кровопускателя", round: 1 });
    const buffCtx = {};
    applyActiveBuffsContext(buffCtx, daemon, daemon.system, daemon.items);
    assert.ok(buffCtx.mechanicalStatesList.some(s => s.name.includes("Проявление:")), "Daemon Manifestation countdown pill shown in active-buffs");

    await endOfTurn(daemon);
    assert.equal(daemon.flags["warhammer-dbc"].daemonManifestation.roundsLeft, 1, "Manifestation decremented 2 -> 1 at endOfTurn");
    await endOfTurn(daemon);
    assert.equal(daemon.flags["warhammer-dbc"].daemonManifestation, undefined, "Manifestation expired and cleared on 0");

    // 2. Navigator Power (_activateNavigatorPower) emits both oppose and apply buttons in chat card!
    const nav = makeActor({ name: "Navigator" });
    const powerItem = {
      id: "np1",
      name: "The Lidless Stare / Взгляд Без Века",
      type: "navigatorPower",
      system: {
        grade: "adept",
        testChar: "wp",
        testMod: 0,
        opposed: true,
        damage: "1d10+4",
        damageType: "energy",
        penetration: 0,
        effect: "Взгляд Без Века"
      }
    };
    const fakeSheet = {
      actor: nav,
      _getFatiguePenalty: () => 0,
      _addFatigue: async () => {},
      _ipChange: async () => {}
    };
    await PowerMixin.prototype._activateNavigatorPower.call(fakeSheet, powerItem);
    const navHtml = msgs[msgs.length - 1]?.content || "";
    assert.ok(navHtml.includes("wh-nav-oppose-btn"), "Navigator opposed power renders resistance button");
    assert.ok(navHtml.includes("wh-nav-apply-btn"), "Navigator power renders structured AE apply button");
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.Roll = prevRoll;
    globalThis.game = prevGame;
    globalThis.CONFIG = prevConfig;
  }
});
