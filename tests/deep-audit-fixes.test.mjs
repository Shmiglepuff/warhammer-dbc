import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { ACTOR_SYNC_KEYS } from "../module/seed/world-sync/config.mjs";
import { TRACKED_STATIC_KEYS } from "../module/helpers/item-manual-fields.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";
import { NL_ARCHETYPES } from "../module/constants/nightlords-chargen.mjs";
import { DRUKHARI_CHEMISTRY } from "../module/constants/drukhari-bio.mjs";
import { creationGearDocAllowed, effectiveGearRarity } from "../module/sheets/character/creation/gear-rules.mjs";
import { GearGrantCreationMixin } from "../module/sheets/character/creation/gear-grant.mjs";
import { createTalentsFromList } from "../module/sheets/character/grant-lists.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { hasSeerPath, racialAffinityShift } from "../module/constants/advancement.mjs";
import { isPsyPathAvailable } from "../module/sheets/character/psy-rules.mjs";
import { creedDoctrineOf, hasLightShroud } from "../module/helpers/death-cult.mjs";
import { setEngineStage } from "../module/automation/apps/elite-hub/actions.mjs";
import { buildGiftItems } from "../module/sheets/demon-prince/gifts.mjs";
import { harvestGeneFarm } from "../module/helpers/apothecarion/pipeline.mjs";
import { getCriticalEffect } from "../module/constants/critical-tables.mjs";
import { isCombatantDead } from "../module/combat/initiative.mjs";
import { mergePropEntry, mergeWeaponPropEntries } from "../module/combat/weapon-mods.mjs";
import { applyShieldRatingQuality, qualityEffects } from "../module/constants/quality.mjs";
import { qualityMeleeMod, qualityParryMod } from "../module/automation/core/rules-math.mjs";
import { calculateDamageAbsorption } from "../module/combat/damage/absorption.mjs";
import { calcMaxAP } from "../module/combat/auto-combat/budget.mjs";
import { applyDamageDiceMods } from "../module/combat/weapon-properties.mjs";
import { dmgFromDataset } from "../module/hooks/dataset.mjs";
import { estimateNetDamageForTarget } from "../module/automation/combat/ablative/interception.mjs";
import { resolvePsyPhenomenaAndWarpShock } from "../module/sheets/character/psy-execute-phenomena.mjs";
import { evaluateOpposedCyberHack } from "../module/helpers/noosphere-hacking.mjs";
import { matchSlashCommands } from "../module/apps/gm-console/command-palette.mjs";
import { CanvasWeatherRenderer } from "../module/weather/renderer.mjs";
import { collectEnvelopeSubsectorNames } from "../module/apps/sector/systems-ctx.mjs";
import { autoCollectTerminalIntel } from "../module/apps/sector/webway/webway-model.mjs";
import { buildStarChart } from "../module/sheets/star-system/context-chart.mjs";
import {
  emitSystemPing, getActiveSystemPings, clearExpiredSystemPings, setSystemPingListener
} from "../module/apps/sector/holo-pings.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeCharActor(overrides = {}) {
  const base = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  const sys = { ...base, ...(overrides.system || {}) };
  if (overrides.system?.characteristics) {
    for (const [k, v] of Object.entries(overrides.system.characteristics)) {
      sys.characteristics[k] = { ...sys.characteristics[k], ...v };
    }
  }
  const items = overrides.items ? [...overrides.items] : [];
  items.filter = Array.prototype.filter.bind(items);
  items.find = Array.prototype.find.bind(items);
  items.some = Array.prototype.some.bind(items);
  items.map = Array.prototype.map.bind(items);
  const flags = overrides.flags ? structuredClone(overrides.flags) : {};
  const actor = {
    id: overrides.id || "act-audit",
    name: overrides.name || "Тест Актор",
    type: overrides.type || "character",
    isOwner: true,
    system: sys,
    items,
    flags,
    effects: [],
    getFlag(ns, key) { return flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) { flags[ns] = flags[ns] || {}; flags[ns][key] = val; },
    async update(patch) {
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return actor;
    },
    async createEmbeddedDocuments(_type, arr) {
      for (const d of arr) items.push({ id: `it-${items.length + 1}`, ...d });
      return arr;
    }
  };
  return actor;
}

// ── BATCH A: CharGen, Grants & P0s ───────────────────────────────────────────

test("Audit Batch A: Drukhari chemistry flags, Numen talent pool, NL10 Push the Limit, and talent deduplication", async () => {
  assert.ok(DRUKHARI_CHEMISTRY.length > 0 && DRUKHARI_CHEMISTRY.every(i => i.system?.drukhari === true), "DRUKHARI_CHEMISTRY must have drukhari: true");
  assert.equal(effectiveGearRarity(DRUKHARI_CHEMISTRY[0], { raceKey: "drukhari" }).rarity, DRUKHARI_CHEMISTRY[0].system.availability, "Drukhari should not suffer xeno rarity penalty on Drukhari chemistry");
  const drStim = DRUKHARI_CHEMISTRY.find(i => /стим|наркотик|детокс|алхими|combat\s*drug/i.test(`${i.name} ${i.system?.description || ""}`));
  assert.ok(drStim, "DRUKHARI_CHEMISTRY must include stims/alchemy items");
  assert.equal(
    creationGearDocAllowed(drStim, { kind: "chemistry", rarity: 3, scopedFilter: "drukhariStims" }, { raceKey: "drukhari" }, "Друкхари"),
    true,
    "Drukhari stim/alchemy must pass drukhariStims filter"
  );
  assert.equal(
    creationGearDocAllowed({ name: "Imperial Medkit", type: "gear", system: { availability: 1 } }, { kind: "gear", rarity: 3, scopedFilter: "drukhariStims" }, { raceKey: "drukhari" }),
    false,
    "Non-Drukhari non-drug gear must NOT pass drukhariStims filter"
  );

  assert.deepEqual(ARCHETYPES.numen?.freeTalentPool, { t1: 12, t2: 2, t3: 0 }, "Numen archetype must grant 12 T1 + 2 T2 free talent pool");
  const nl10 = NL_ARCHETYPES.nl10;
  const nl10Tal = Array.isArray(nl10?.talents) ? nl10.talents.join(", ") : String(nl10?.talents || "");
  assert.ok(nl10 && /Push the Limit/i.test(nl10Tal), "nl10 must reference valid talent Push the Limit instead of non-existent Tinkerer");
  assert.ok(!/\bTinkerer\b/i.test(nl10Tal));

  // Talent fallback library + exact (name|spec) deduplication for repeatable talents
  const prevGame = globalThis.game;
  globalThis.game = { packs: new Map() };
  try {
    const actor = makeCharActor();
    const added = await createTalentsFromList(actor, [
      "Trench Bomber",
      "Canticle of Hate",
      "Weapon Training (Las)",
      "Weapon Training (Las)",
      "Weapon Training (SP)"
    ], "Архетип");
    assert.equal(added, 4, "Should resolve fallback talents and deduplicate identical Weapon Training (Las) while keeping distinct (SP)");
    const trench = actor.items.find(i => /Trench Bomber/i.test(i.name));
    assert.ok(trench && trench.system.tier > 0 && !/уточните выбор вручную/i.test(trench.system.benefit || ""), "Trench Bomber must resolve from LOYALIST_TALENTS_LIBRARY");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Audit Batch A: _grantCreationGear end-to-end resolves Aegis, Eldar Void Armor, (×3) qty, and (Best.Q, +Mono)", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const mockDocs = [
    { _id: "aegis", id: "aegis", type: "armor", name: "Броня Эгида / Aegis Armour", system: { armorType: "power", quality: "common" }, toObject() { return { _id: this._id, name: this.name, type: this.type, system: structuredClone(this.system) }; } },
    { _id: "eldVoid", id: "eldVoid", type: "armor", name: "Эльдарская Пустотная Броня / Eldar Void Armor", system: { armorType: "mesh", eldar: true, quality: "common" }, toObject() { return { _id: this._id, name: this.name, type: this.type, system: structuredClone(this.system) }; } },
    { _id: "impVoid", id: "impVoid", type: "armor", name: "Пустотная Броня / Void Armour", system: { armorType: "carapace", quality: "common" }, toObject() { return { _id: this._id, name: this.name, type: this.type, system: structuredClone(this.system) }; } },
    { _id: "sword", id: "sword", type: "weapon", name: "Меч / Sword", system: { weaponClass: "melee", quality: "common", weaponProps: [{ key: "primitive" }], penetration: 0, special: "" }, toObject() { return { _id: this._id, name: this.name, type: this.type, system: structuredClone(this.system) }; } },
    { _id: "bsPat", id: "bsPat", type: "gear", name: "Шаблон Костепевца / Bonesinger Pattern", system: { quantity: 1, quality: "common" }, toObject() { return { _id: this._id, name: this.name, type: this.type, system: structuredClone(this.system) }; } }
  ];
  const makePack = (collection, types) => {
    const list = mockDocs.filter(d => types.includes(d.type));
    return {
      collection,
      async getIndex() { return list.map(d => ({ _id: d._id, name: d.name })); },
      async getDocument(id) { return list.find(d => d._id === id) || null; }
    };
  };
  const packs = new Map([
    ["warhammer-dbc.armor", makePack("warhammer-dbc.armor", ["armor"])],
    ["warhammer-dbc.weapons", makePack("warhammer-dbc.weapons", ["weapon"])],
    ["warhammer-dbc.gear", makePack("warhammer-dbc.gear", ["gear"])]
  ]);
  globalThis.game = { packs, settings: { get: () => "publicroll" } };
  globalThis.ChatMessage = { create: async () => ({}), getSpeaker: () => ({}) };
  try {
    const actor = makeCharActor({ system: { race: "azuriane" } });
    const fakeSheet = Object.create(GearGrantCreationMixin.prototype);
    fakeSheet.actor = actor;
    fakeSheet._splitTopLevel = (s) => String(s || "").split(/,\s*(?![^()]*\))/).map(x => x.trim()).filter(Boolean);
    await fakeSheet._grantCreationGear({
      race: { gear: "" },
      past: null,
      sub: null,
      arch: { gear: "L. Power Armour (Эгида), Void Armor, Sword (Best.Q, +Mono), Bonesinger Pattern (×3)" },
      archKey: "testArch",
      raceKey: "azuriane",
      isAstartes: false,
      gearPicks: []
    });
    assert.ok(actor.items.some(i => i.name.includes("Эгида")), "L. Power Armour (Эгида) must resolve to Броня Эгида");
    assert.ok(actor.items.some(i => i.name.includes("Эльдарская Пустотная Броня")), "Eldar Void Armor must resolve to Эльдарская Пустотная Броня");
    const sw = actor.items.find(i => i.name.includes("Sword"));
    assert.ok(sw, "Sword (Best.Q, +Mono) must be granted");
    assert.equal(sw.system.quality, "best", "(Best.Q, +Mono) must set quality: best");
    assert.equal(sw.system.penetration, 2, "(Best.Q, +Mono) must apply +2 Pen from Mono");
    assert.ok(!sw.system.weaponProps.some(p => p.key === "primitive"), "(Best.Q, +Mono) must strip Primitive");
    const pats = actor.items.filter(i => i.name.includes("Bonesinger Pattern"));
    assert.equal(pats.length, 3, "Bonesinger Pattern (×3) must grant 3 items");
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

// ── BATCH B: Schema, Factions, Sheets & Progression ──────────────────────────

test("Audit Batch B: Schema defaults, sync keys, Seer civilPsyker, Possession Gifts, Familiar, Death Cult, Chaos Pact, DP Aura, Gene Farm", async () => {
  // Schema & sync keys
  assert.ok(Array.isArray(SYSTEM_DEFAULTS.Actor.character.eldanarFriendlyChars));
  assert.ok(Array.isArray(SYSTEM_DEFAULTS.Actor.character.eldanarFriendlySkills));
  assert.equal(SYSTEM_DEFAULTS.Item.vehicleGear.slug, "");
  assert.equal(SYSTEM_DEFAULTS.Item.cybernetic.eldar, false);
  assert.equal(SYSTEM_DEFAULTS.Item.implant.eldar, false);
  assert.equal(SYSTEM_DEFAULTS.Item.talent.alwaysHostile, false);
  assert.equal(SYSTEM_DEFAULTS.Item.trait.effects.flyerAgMult, 0);
  assert.ok(ACTOR_SYNC_KEYS.implant.includes("eldar"));
  assert.ok(TRACKED_STATIC_KEYS.has("daemonWeapon") && TRACKED_STATIC_KEYS.has("rating"));

  // Seer path & dist_kostyanye_otvaly
  assert.equal(hasSeerPath(makeCharActor({ system: { currentPath: "civilPsyker" } })), true);
  assert.equal(hasSeerPath(makeCharActor({ system: { currentPath: "Путь Гражданского Псайкера" } })), true);
  const kostActor = makeCharActor({
    system: { race: "drukhari", drukhariDistrict: "dist_kostyanye_otvaly" }
  });
  assert.equal(racialAffinityShift(kostActor, "skill", { key: "forbiddenLore", spec: "Xenos" }).forceCat, "ally", "dist_kostyanye_otvaly must recognize forbiddenLore (Xenos) case-insensitively");
  assert.equal(racialAffinityShift(kostActor, "skill", { key: "scholasticLore", spec: "Beasts" }).forceCat, "ally", "dist_kostyanye_otvaly must recognize scholasticLore (Beasts) case-insensitively");

  // Possession Gifts: Панцирь (natArmourAP, non-stacking with Machine) & Гигант (+10 wounds, -1 speedMod)
  const possActor = makeCharActor({
    system: {
      alignment: "heretic",
      possessed: true,
      possession: { manifested: true },
      corruption: { value: 40 },
      wounds: { value: 12, max: 12 },
      characteristics: { s: { base: 30 }, t: { base: 30 }, ag: { base: 30 } }
    },
    items: [
      { id: "g1", type: "talent", name: "Дар: Панцирь", system: {} },
      { id: "g2", type: "talent", name: "Дар: Гигант", system: {} },
      { id: "m1", type: "trait", name: "Machine (4)", system: { rating: 4, effects: { machine: 4 } } }
    ]
  });
  prepareCharacterData(possActor);
  assert.equal(possActor.system.absorption.armorOnly.body, 4, "Панцирь (Natural Armour 4) must NOT stack with Machine (4)");
  assert.equal(possActor.system.wounds.max, 22, "Гигант must grant +10 Wounds");
  assert.equal(possActor.system.traitSpeedMod, -1, "Гигант must cancel +1 SPD from +1 Size");

  // Psyber-Familiar via flags["warhammer-dbc"].minions
  const famActor = makeCharActor({
    flags: { "warhammer-dbc": { minions: [{ uuid: "Actor.fam1", alias: "Псайбер-ворон", role: "minion" }] } }
  });
  assert.equal(isPsyPathAvailable(famActor, "familiar"), true, "Psyber-Familiar linked via minions flag must unlock familiar psy path");

  // Death Cult: Палач regex & hasLightShroud effective AP / Hard mod / Max.A cap
  const execActor = makeCharActor({
    items: [{ id: "t1", type: "trait", name: "Кредо Культа (Палач)", system: {} }]
  });
  assert.equal(creedDoctrineOf(execActor), "executioner", "creedDoctrineOf must match singular Палач");

  const shroudBest = makeCharActor({
    items: [{ id: "a1", type: "armor", name: "Mesh", system: { equipped: true, body: 4, quality: "best", properties: [], maxAgility: 100 } }]
  });
  assert.equal(hasLightShroud(shroudBest), false, "Best.Q 4 AP armor becomes 5 AP > 4 and must break Light Shroud");

  const shroudModHard = makeCharActor({
    items: [
      { id: "a1", type: "armor", name: "Mesh", system: { equipped: true, body: 3, quality: "common", properties: [], maxAgility: 100 } },
      { id: "m1", type: "armorMod", name: "Reinforced Plates", system: { installedOn: "a1", effects: { addProps: ["hard"] } } }
    ]
  });
  assert.equal(hasLightShroud(shroudModHard), false, "armorMod adding Hard property must break Light Shroud");

  // Chaos Pact stage drop resets toggles with minStage > nextStage
  const vampActor = makeCharActor({
    flags: {
      "warhammer-dbc": {
        eliteEngines: {
          "Вампир": { stage: 2, counters: { thirst: 5 }, toggles: { combatForm: true }, lists: {} }
        }
      }
    }
  });
  const resStage = await setEngineStage(vampActor, "Вампир", 1);
  assert.equal(resStage.toggles.combatForm, false, "Dropping Vampire stage below 2 must disable combatForm toggle");

  // Demon Prince Aura shieldType === "through"
  const auraBuilt = buildGiftItems({ key: "daemonAura" }, "g-aura", 3, 1, {});
  assert.equal(auraBuilt.items[0].system.shieldType, "through", "Демоническая Аура must be shieldType: 'through'");

  // Apothecarion Gene-Seed Farm critFail destruction vs normal 0-yield failure
  const critFarmRes = harvestGeneFarm({ id: "f1", lineage: "ultramarines", seedsIn: 2, cyclesDone: 0, status: "growing" }, { rollVal: 99, threshold: 50 });
  assert.equal(critFarmRes.destroyed, true);
  assert.equal(critFarmRes.farm.seedsIn, 0);
  assert.equal(critFarmRes.farm.status, "destroyed");
  const blockedRes = harvestGeneFarm(critFarmRes.farm, { rollVal: 10, threshold: 80 });
  assert.equal(blockedRes.blocked, true, "Destroyed farm must block subsequent harvesting");

  const normalFail1Seed = harvestGeneFarm({ id: "f2", lineage: "ultramarines", seedsIn: 1, cyclesDone: 0, status: "growing" }, { rollVal: 70, threshold: 50 });
  assert.equal(normalFail1Seed.produced, 0);
  assert.equal(normalFail1Seed.destroyed, false, "Normal failure on 1 seed must NOT mark farm destroyed");
  assert.equal(normalFail1Seed.farm.status, "harvested");
});

// ── BATCH C: Combat, Damage, Armor, Shields & Psyker ─────────────────────────

test("Audit Batch C: Blast critical normalization, Undying skip, weapon props, Artisan quality, absorption order, Primitive armor, Distortion, AP & Psyker", async () => {
  // No 'explosive' damageType in bestiary files + fallback normalization in critical-tables
  for (const rel of ["module/constants/bestiary-daemons.mjs", "module/constants/bestiary-nurgle.mjs", "module/constants/bestiary-tyranids.mjs"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!/damageType:\s*"explosive"/.test(src), `${rel} must use damageType: "blast", not "explosive"`);
  }
  assert.ok(getCriticalEffect("explosive", "Торс", 3), "getCriticalEffect must normalize legacy 'explosive' to 'blast'");

  // Undying combatant is NOT skipped while active, skipped when expired
  const undyingActive = {
    isDefeated: true,
    actor: makeCharActor({
      items: [{ id: "u1", type: "trait", name: "Undying / Неумирающий", system: {} }],
      flags: { "warhammer-dbc": { undyingRounds: { remaining: 3, expired: false } } }
    })
  };
  assert.equal(isCombatantDead(undyingActive), false, "Active Undying combatant must not be skipped as dead");
  const undyingExpired = {
    isDefeated: true,
    actor: makeCharActor({
      items: [{ id: "u1", type: "trait", name: "Undying / Неумирающий", system: {} }],
      flags: { "warhammer-dbc": { undyingRounds: { remaining: 0, expired: true } } }
    })
  };
  assert.equal(isCombatantDead(undyingExpired), true, "Expired Undying combatant must be treated as dead");

  // mergePropEntry preserves ratingText & mergeWeaponPropEntries merges Artisan Melee grantsProps
  const plist = [];
  mergePropEntry(plist, { key: "rad", rating: 0, ratingText: "2d10" });
  assert.equal(plist[0].ratingText, "2d10", "mergePropEntry must preserve ratingText");

  const artisanSword = {
    type: "weapon",
    name: "Эльдарский Меч",
    system: { weaponClass: "melee", eldar: true, quality: "artisan", weaponProps: [] }
  };
  const mergedArt = mergeWeaponPropEntries(artisanSword, null, null);
  assert.ok(mergedArt.some(p => p.key === "stepByStep"), "Artisan melee weapon must gain stepByStep");
  assert.ok(mergedArt.some(p => p.key === "duelingWeapon"), "Artisan melee weapon must gain duelingWeapon");
  assert.equal(qualityMeleeMod(artisanSword), 15);
  assert.equal(qualityParryMod(artisanSword), 15);

  // Artisan forcefield +5 rating capped at 99
  const artShield = { type: "forcefield", name: "Теневое Поле", system: { drukhari: true, quality: "artisan", ratingMax: 50, overloadThreshold: 15 } };
  assert.equal(applyShieldRatingQuality(50, 15, "artisan", artShield), 55);
  assert.equal(applyShieldRatingQuality(97, 15, "artisan", artShield), 99);

  // Non-stacking Primitive armor does not subtract from winning Hi-Tech armor
  const mixArmorActor = makeCharActor({
    items: [
      { id: "pa", type: "armor", name: "Power Armor", system: { equipped: true, stacks: false, body: 10, head: 10, leftArm: 10, rightArm: 10, leftLeg: 10, rightLeg: 10, properties: [] } },
      { id: "pr", type: "armor", name: "Hide", system: { equipped: true, stacks: false, body: 3, head: 3, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3, properties: ["primitive"] } }
    ]
  });
  prepareCharacterData(mixArmorActor);
  assert.equal(mixArmorActor.system.absorption.armorOnly.body, 10);
  assert.equal(mixArmorActor.system.absorption.primitive.body, 0, "Losing non-stacking Primitive armor must not leak into absorption.primitive");

  // computeAbsorption ordering: Eye skips flak/vsType/Auramite Mastery; Auramite Mastery applies before Lance 20 cap
  const custActor = makeCharActor({
    system: {
      auramite: true,
      characteristics: { t: { base: 50 } }
    },
    items: [
      { id: "ca", type: "armor", name: "Аурамитовая Броня", system: { equipped: true, armorType: "power", body: 20, head: 20, leftArm: 20, rightArm: 20, leftLeg: 20, rightLeg: 20, visorAP: 2, properties: ["flak"] } },
      { id: "am", type: "talent", name: "Auramite Mastery / Мастер Аурамита", system: {} }
    ]
  });
  prepareCharacterData(custActor);

  const eyeRes = calculateDamageAbsorption(custActor, {
    rawDamage: 20, penetration: 0, damageType: "blast", subtype: "Fr",
    hitLocation: "Глаз (Голова)", blastHit: true, powerField: true
  });
  assert.equal(eyeRes.armorAP, 2, "Eye shot must only count natural head + visorAP, ignoring flak and Auramite Mastery");

  const lanceRes = calculateDamageAbsorption(custActor, {
    rawDamage: 30, penetration: 0, damageType: "energy",
    hitLocation: "Торс", lance: true, powerField: true
  });
  assert.equal(lanceRes.armorAP, 20, "Lance 20-AP cap must apply AFTER Auramite Mastery +2 AP");

  // Distortion rerolls 1s, dataset blast > 0, ablative interception distortion > 1, calcMaxAP on stupor/helpless
  assert.equal(applyDamageDiceMods("2d10+4", { distortionRating: 2 }), "2d10r1+4");
  assert.equal(dmgFromDataset({ blast: "3", damage: "10" }).blastHit, true);
  assert.equal(estimateNetDamageForTarget(mixArmorActor, { damage: "12", distortion: "2" }).soak, 0);
  assert.equal(calcMaxAP(makeCharActor({ system: { conditions: { stupor: true } } })), 0);
  assert.equal(calcMaxAP(makeCharActor({ system: { conditions: { helpless: true } } })), 0);

  // Eldar non-Seer overload triggers guaranteed Phenomena even on phenOnly66 path
  const prevRoll = globalThis.Roll;
  globalThis.Roll = class MockRoll {
    constructor(f) { this.formula = f; this.total = 42; }
    async evaluate() { return this; }
  };
  try {
    const loyalNotes = [];
    const phen = await resolvePsyPhenomenaAndWarpShock({
      actor: makeCharActor({ system: { psyker: { rating: 3 } } }),
      opts: { eldar: true },
      NAT: {},
      PATH: { phenOnly66: true, label: "Руны" },
      MODE: { phenomena: "double" },
      tpfx: { notes: [] },
      effMode: "normal",
      rv: 30,
      success: true,
      fullEPR: 3,
      phenMod: 0,
      curCorVal: 0,
      drukhariPain: { active: false },
      actorUpdates: {},
      loyalNotes,
      toadNotes: [],
      eldarOverload: { active: true, note: "Перегрузка непровидца" }
    });
    assert.equal(phen.phenomena, true, "Eldar overload must trigger guaranteed Phenomena even on phenOnly66 path");
  } finally {
    globalThis.Roll = prevRoll;
  }
});

// ── BATCH D: GM Console, Hacking, Weather & Bestiary ─────────────────────────

test("Audit Batch D: /язык slash command, Cyber-Hack forcedWin, Weather _flashLayer init, and Auspex pack", () => {
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  try {
    const matches1 = matchSlashCommands("/язык eldar Привет");
    assert.ok(matches1.some(m => m.id === "slash:lang"), "/язык must be matched by matchSlashCommands");
    const matches2 = matchSlashCommands("/eldar Привет");
    assert.ok(matches2.some(m => m.id === "slash:lang"), "/eldar shortcut must be matched by matchSlashCommands");
  } finally {
    globalThis.game = prevGame;
  }

  // Cyber-Hack minigame victory guarantees attackerWin & itemPatch even vs high Ward
  const tp = makeCharActor({
    system: {
      isTechpriest: true,
      noosphere: { connected: true },
      characteristics: { int: { base: 40, total: 40, bonus: 4 } },
      skills: { techUse: { rank: "knows", total: 40 } }
    }
  });
  const targetItem = {
    id: "wp1", type: "weapon", name: "Ward-8 Bolter",
    system: { quality: "best", cyber: { ward: 8 } }
  };
  const hackRes = evaluateOpposedCyberHack({
    attacker: tp,
    defenderActor: makeCharActor(),
    targetItem,
    methodKey: "numericaCurse",
    attackerRoll: 1,
    defenderRoll: 100,
    forcedWin: true,
    forcedDos: 2
  });
  assert.equal(hackRes.attackerWin, true, "Winning hacking minigame must guarantee attackerWin even against high Ward");
  assert.ok(hackRes.itemPatch, "Winning hacking minigame must produce valid itemPatch");

  // Weather renderer _flashLayer initialized to undefined so lazy lookup runs
  const wr = new CanvasWeatherRenderer();
  assert.equal(wr._flashLayer, undefined);
  wr.teardown();
  assert.equal(wr._flashLayer, undefined);

  // Bestiary Auspex points to tools pack
  const nlLib = fs.readFileSync(path.join(ROOT, "module/constants/nightlords-library.mjs"), "utf8");
  assert.ok(!/pack:\s*"gear",\s*q:\s*\["Ауспекс"/.test(nlLib), "nightlords-library Auspex must use pack: 'tools'");
  const bForge = fs.readFileSync(path.join(ROOT, "module/constants/bestiary-forge.mjs"), "utf8");
  assert.ok(!/gear\(\["Ауспекс",\s*"Auspex"\]\)/.test(bForge), "bestiary-forge Auspex must use tool(...)");
});

// ── BATCH E: Space, Sector, 3D System, Webway & Protectorate ───────────────────

test("Audit Batch E: Multi-sector _extra subsectors, Webway gmOnly intel filter, and 3+ star chart layout", () => {
  const names = collectEnvelopeSubsectorNames({
    subsectors: [{ name: "Главный Субсектор" }],
    _extra: {
      sec2: { subsectors: [{ name: "Коронус Внешний" }] }
    }
  });
  assert.ok(names.has("Главный Субсектор") && names.has("Коронус Внешний"), "collectEnvelopeSubsectorNames must scan raw._extra");

  // Webway terminal intel skips gmOnly edges and gmOnly nodes
  const ww = {
    nodes: [
      { id: "t1", kind: "terminal", gmOnly: false, deadEnd: false },
      { id: "n1", kind: "hall", gmOnly: false, deadEnd: false },
      { id: "nSecret", kind: "hall", gmOnly: true, deadEnd: false },
      { id: "nViaSecretEdge", kind: "hall", gmOnly: false, deadEnd: false }
    ],
    edges: [
      { id: "e1", a: "t1", b: "n1", gmOnly: false, isNexusLink: false },
      { id: "e2", a: "t1", b: "nSecret", gmOnly: false, isNexusLink: false },
      { id: "e3", a: "t1", b: "nViaSecretEdge", gmOnly: true, isNexusLink: false }
    ]
  };
  const intel = autoCollectTerminalIntel(ww, "t1", 2);
  assert.deepEqual(intel.nodeIds, ["n1"], "Terminal intel must not reveal gmOnly nodes or nodes behind gmOnly edges");
  assert.deepEqual(intel.edgeIds, ["e1"], "Terminal intel must not reveal gmOnly edges or edges leading to gmOnly nodes");

  // Star chart renders all 3 stars in a trinary group
  const chart = buildStarChart([
    { id: "s1", name: "Альфа", starClass: "yellowDwarf" },
    { id: "s2", name: "Бета", starClass: "redDwarf" },
    { id: "s3", name: "Гамма", starClass: "whiteDwarf" }
  ], [], "trinary-test", []);
  assert.equal(chart.stars.length, 3, "buildStarChart must render all 3 stars in a trinary group");
});

test("Faith prayer summary grid does not squish title, and Star System tactical pings work over socket", () => {
  const faithCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-faith.css"), "utf8");
  assert.match(faithCss, /\.fb-row > summary\s*\{[^}]*grid-template-columns:\s*12px minmax\(0,\s*1fr\) auto;/,
    "Faith summary must use 3-column grid so .fb-short never crushes .fb-name");
  assert.match(faithCss, /\.fb-name\s*\{[^}]*overflow-wrap:\s*break-word;/,
    ".fb-name must not use overflow-wrap: anywhere");
  assert.match(faithCss, /\.fb-short\s*\{[^}]*grid-column:\s*2 \/ -1;\s*grid-row:\s*2;/,
    ".fb-short must sit cleanly on row 2 spanning columns 2..-1");
  assert.match(faithCss, /\.fb-row\[open\] \.fb-short\s*\{\s*display:\s*none;\s*\}/,
    "Open faith rows must hide .fb-short with display: none");

  const prevGame = globalThis.game;
  const emitted = [];
  let sockHandler = null;
  globalThis.game = {
    user: { id: "u-local", name: "Инквизитор", color: { css: "#5bf0a8" } },
    socket: {
      on(ch, fn) { if (ch === "system.warhammer-dbc") sockHandler = fn; },
      emit(ch, payload) { emitted.push({ ch, payload }); }
    }
  };
  try {
    const received = [];
    setSystemPingListener("test-sys", entry => received.push(entry));
    const local = emitSystemPing("sys-alpha", 142.4, -88.7, {
      targetKind: "body", targetId: "pl-1", label: "Агримир", atlasId: "sec-1"
    });
    assert.ok(local && local.sysId === "sys-alpha" && local.wx === 142 && local.wz === -89);
    assert.equal(local.targetKind, "body");
    assert.equal(local.targetId, "pl-1");
    assert.equal(local.color, "#5bf0a8");
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].payload.type, "systemPing");

    assert.equal(getActiveSystemPings(performance.now(), "sys-alpha").length, 1);
    assert.equal(getActiveSystemPings(performance.now(), "sys-other").length, 0);

    // Remote systemPing from another player triggers listener & stores entry
    assert.equal(typeof sockHandler, "function", "Socket listener must be installed");
    sockHandler({
      type: "systemPing", id: "remote-1", senderId: "u-other", userName: "Навигатор",
      sysId: "sys-alpha", wx: -200, wz: 310, targetKind: "ship", targetId: "sh-9",
      label: "Меч Зари", color: "#ff8844", dur: 4000
    });
    // Self-echo ignored
    sockHandler({
      type: "systemPing", id: "self-echo", senderId: "u-local", userName: "Инквизитор",
      sysId: "sys-alpha", wx: 0, wz: 0
    });
    assert.equal(received.length, 1);
    assert.equal(received[0].targetKind, "ship");
    assert.equal(received[0].targetId, "sh-9");
    assert.equal(getActiveSystemPings(performance.now(), "sys-alpha").length, 2);

    clearExpiredSystemPings(performance.now() + 20000);
    assert.equal(getActiveSystemPings(performance.now() + 20000, "sys-alpha").length, 0);
    setSystemPingListener("test-sys", null);
  } finally {
    globalThis.game = prevGame;
  }
});
