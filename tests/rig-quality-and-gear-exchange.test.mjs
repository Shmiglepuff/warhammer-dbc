import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  resolveRigProfile,
  expandSlots,
  isContainerRig,
  computeRigEncumbranceAndMove
} from "../module/constants/rig.mjs";
import { qualityCategory, qualityEffects } from "../module/constants/quality.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import {
  GEAR_MOD_EXCHANGE_COUNT,
  GEAR_MOD_EXCHANGE_MAX_RARITY,
  isExchangeableStartingGear,
  sanitizeGearExchanges,
  totalGearExchangedCount,
  isExchangeableActorItem
} from "../module/sheets/character/creation/gear-rules.mjs";
import { GearGrantCreationMixin } from "../module/sheets/character/creation/gear-grant.mjs";
import { executeActorGearModExchange } from "../module/sheets/character/creation/gear-exchange.mjs";

const ROOT = process.cwd();

function makeRigFromLib(nameFragment, quality = "common", extraRig = {}, id = "rig1") {
  const src = GEAR_LIBRARY.find(g => g.name.toLowerCase().includes(nameFragment.toLowerCase()));
  assert.ok(src, `Expected gear library item matching "${nameFragment}"`);
  return {
    id,
    name: src.name,
    type: "gear",
    system: {
      ...structuredClone(src.system),
      quality,
      rig: { ...structuredClone(src.system.rig), ...extraRig }
    }
  };
}

function makeDerivedActor({ items = [], stowage = {}, race = "human", ag = 40, s = 40, t = 40 } = {}) {
  const actor = {
    id: "actor1",
    name: "Тестовый боец",
    type: "character",
    items,
    flags: { "warhammer-dbc": { stowage } },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: {
      race,
      size: 0,
      characteristics: {
        ws: { base: 30, advances: 0, mod: 0 },
        bs: { base: 30, advances: 0, mod: 0 },
        s:  { base: s,  advances: 0, mod: 0 },
        t:  { base: t,  advances: 0, mod: 0 },
        ag: { base: ag, advances: 0, mod: 0 },
        int:{ base: 30, advances: 0, mod: 0 },
        per:{ base: 30, advances: 0, mod: 0 },
        wp: { base: 30, advances: 0, mod: 0 },
        fel:{ base: 30, advances: 0, mod: 0 },
        inf:{ base: 30, advances: 0, mod: 0 }
      },
      wounds: { value: 10, max: 10 },
      fatigue: { value: 0, max: 4 },
      encumbrance: { current: 0, max: 0 },
      movement: { halfMove: 0, move: 0, charge: 0, run: 0 },
      conditions: {},
      armor: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 },
      skills: {},
      groupSkills: {}
    }
  };
  prepareCharacterData(actor, actor.system);
  return actor;
}

test("Rig quality engine: all 10 canonical DoomBC rigs scale slots, magLocks, comfort, stealth, and weight by quality", () => {
  // 1. Backpack
  const bpPoor = resolveRigProfile(makeRigFromLib("Backpack", "poor"));
  assert.equal(bpPoor.container, true);
  assert.equal(bpPoor.noRun, true);
  assert.equal(bpPoor.containerWeightDiscount, 0);

  const bpGood = resolveRigProfile(makeRigFromLib("Backpack", "good"));
  assert.equal(bpGood.container, true);
  assert.equal(bpGood.noRun, false);
  assert.equal(bpGood.containerWeightDiscount, 20);
  assert.equal(bpGood.magLocks.length, 0);

  const bpBestItem = makeRigFromLib("Backpack", "best");
  const bpBest = resolveRigProfile(bpBestItem);
  assert.equal(bpBest.container, true, "Best.Q Backpack keeps container compartment alongside magLocks");
  assert.equal(isContainerRig(bpBestItem), true);
  assert.equal(bpBest.containerWeightDiscount, 20);
  const bpBestSlots = expandSlots(bpBestItem);
  assert.equal(bpBestSlots.length, 4, "Best.Q Backpack adds 4 mag locks (3x3 + 5x1×2 + 3x1)");
  assert.ok(bpBestSlots.every(s => s.isMag));
  assert.equal(bpBestSlots[0].size, "3x3");
  assert.equal(bpBestSlots[0].comfort, "veryAwkward");

  // 2. Bandolier + configurable Good/Best layouts
  assert.equal(resolveRigProfile(makeRigFromLib("Bandolier", "poor")).comfort, "awkward");
  assert.equal(resolveRigProfile(makeRigFromLib("Bandolier", "poor")).canQuickDraw, false);
  const bandGoodDefault = resolveRigProfile(makeRigFromLib("Bandolier", "good"));
  assert.equal(bandGoodDefault.slots.length, 0);
  assert.equal(bandGoodDefault.magLocks[0].size, "2x1");
  assert.equal(bandGoodDefault.magLocks[0].count, 2);
  const bandGoodHybrid = resolveRigProfile(makeRigFromLib("Bandolier", "good", { variant: "hybrid" }));
  assert.equal(bandGoodHybrid.slots[0].count, 2);
  assert.equal(bandGoodHybrid.magLocks[0].count, 1);
  const bandBest = resolveRigProfile(makeRigFromLib("Bandolier", "best"));
  assert.equal(bandBest.multiActionPair, true);

  // 3. Belt
  const beltPoorSlots = expandSlots(makeRigFromLib("Belt / Ремень", "poor"));
  assert.equal(beltPoorSlots.filter(s => s.size === "1x1" && s.canQuickDraw).length, 4);
  assert.equal(beltPoorSlots.filter(s => s.size === "2x1" && !s.canQuickDraw).length, 2);
  const beltGood = resolveRigProfile(makeRigFromLib("Belt / Ремень", "good"));
  assert.equal(beltGood.slots[0].count, 4);
  assert.equal(beltGood.magLocks[0].count, 2);
  assert.equal(resolveRigProfile(makeRigFromLib("Belt / Ремень", "best")).multiActionPair, true);

  // 4. Back Sheath
  assert.equal(resolveRigProfile(makeRigFromLib("Back Sheath", "poor")).loadedSpeedDrop, true);
  assert.equal(resolveRigProfile(makeRigFromLib("Back Sheath", "good")).comfort, "awkward");
  const bsBest = resolveRigProfile(makeRigFromLib("Back Sheath", "best"));
  assert.equal(bsBest.magLocks[0].size, "5x1");
  assert.equal(bsBest.storeComfort, "normal");

  // 5. Boot Holster
  assert.equal(resolveRigProfile(makeRigFromLib("Boot Holster", "poor")).stealthMod, -10);
  assert.equal(resolveRigProfile(makeRigFromLib("Boot Holster", "good")).comfort, "awkward");
  assert.equal(resolveRigProfile(makeRigFromLib("Boot Holster", "best")).canQuickDraw, true);

  // 6. Concealed Holster
  assert.equal(resolveRigProfile(makeRigFromLib("Concealed Holster", "poor")).comfort, "veryAwkward");
  assert.equal(resolveRigProfile(makeRigFromLib("Concealed Holster", "good")).canQuickDraw, true);
  assert.equal(resolveRigProfile(makeRigFromLib("Concealed Holster", "best")).stealthMod, -60);

  // 7. Hip Holster
  assert.equal(resolveRigProfile(makeRigFromLib("Hip Holster", "poor")).comfort, "awkward");
  assert.equal(resolveRigProfile(makeRigFromLib("Hip Holster", "good")).magLocks[0].size, "2x1");
  assert.equal(resolveRigProfile(makeRigFromLib("Hip Holster", "best")).multiActionPair, true);

  // 8. Helmet Hook ignores quality mechanically
  const hhBest = resolveRigProfile(makeRigFromLib("Helmet Hook", "best"));
  assert.equal(hhBest.qualityIgnored, true);
  assert.equal(hhBest.slots[0].size, "3x3");

  // 9. Missile Rack (mortal 7→10, Astartes 14→20, Best.Q repulsors)
  assert.equal(expandSlots(makeRigFromLib("Missile Rack", "common")).length, 7);
  const mrBest = resolveRigProfile(makeRigFromLib("Missile Rack", "best"));
  assert.equal(mrBest.slots[0].count, 10);
  assert.equal(mrBest.ignoreRigAndContentsWeight, true);
  const astartes = { system: { race: "astartes" } };
  assert.equal(expandSlots(makeRigFromLib("Missile Rack", "common"), astartes).length, 14);
  assert.equal(expandSlots(makeRigFromLib("Missile Rack", "best"), astartes).length, 20);

  // 10. Ejector
  assert.equal(resolveRigProfile(makeRigFromLib("Ejector", "common")).storeComfort, "veryAwkward");
  assert.equal(resolveRigProfile(makeRigFromLib("Ejector", "good")).storeComfort, "normal");
  assert.equal(resolveRigProfile(makeRigFromLib("Ejector", "best")).canQuickDraw, true);

  // 11. Frostfather's Belt & Non-cargo back devices (Jump Pack / Gravchute / Vox Caster)
  const ffPoor = resolveRigProfile(makeRigFromLib("Frostfather", "poor"));
  assert.equal(ffPoor.slots.length, 2);
  assert.equal(isContainerRig(makeRigFromLib("Jump Pack", "common")), false);
  assert.equal(isContainerRig(makeRigFromLib("Gravchute", "common")), false);
  assert.equal(isContainerRig(makeRigFromLib("Vox Caster", "common")), false);

  // Quality engine maps rigs to category "rig" instead of generic "misc" test bonuses
  const beltBestItem = makeRigFromLib("Belt / Ремень", "best");
  assert.equal(qualityCategory(beltBestItem), "rig");
  const qFx = qualityEffects(beltBestItem);
  assert.equal(qFx.auto.testMod, undefined);
  assert.ok(qFx.reminders[0].includes("маг. замки"));
});

test("Derived encumbrance & movement apply Backpack Poor/Good/Best, Missile Rack Best, and Back Sheath Poor automatically", () => {
  // Backpack Poor.Q disables Run
  const bpPoor = makeRigFromLib("Backpack", "poor", {}, "bp1");
  const actorPoorBp = makeDerivedActor({ items: [bpPoor] });
  assert.equal(actorPoorBp.system.movement.run, 0);
  assert.equal(actorPoorBp.system.rigEffects.noRun, true);

  // Backpack Good.Q subtracts up to 20 kg of items stowed inside bp:bp2
  const bpGood = makeRigFromLib("Backpack", "good", {}, "bp2"); // weight 1 kg
  const heavyCrate = { id: "crate1", name: "Ящик", type: "gear", system: { weight: 15, quantity: 1 } };
  const outsideGun = { id: "gun1", name: "Болтер", type: "weapon", system: { weight: 7 } };
  const actorGoodBp = makeDerivedActor({
    items: [bpGood, heavyCrate, outsideGun],
    stowage: { crate1: "bp:bp2" }
  });
  // Total raw = 1 + 15 + 7 = 23 kg; discount on backpack contents = min(15, 20) = 15 kg → 8 kg
  assert.equal(actorGoodBp.system.encumbrance.current, 8);
  assert.equal(actorGoodBp.system.rigEffects.weightDiscount, 15);
  assert.ok(actorGoodBp.system.movement.run > 0);

  // Missile Rack Best.Q exempts rack weight (3 kg) AND stowed missiles (8 kg)
  const mrBest = makeRigFromLib("Missile Rack", "best", {}, "mr1");
  const missile = { id: "mis1", name: "Краковая ракета", type: "ammo", system: { weight: 4, quantity: 2 } };
  const pistol = { id: "pis1", name: "Лазпистолет", type: "weapon", system: { weight: 1.5 } };
  const actorMr = makeDerivedActor({
    items: [mrBest, missile, pistol],
    stowage: { mis1: "mr1:s:0:0" }
  });
  assert.equal(actorMr.system.encumbrance.current, 1.5);
  assert.equal(actorMr.system.rigEffects.ignoredWeight, 11);

  // Back Sheath Poor.Q drops Run→Charge and Charge→Move ONLY when a weapon is stowed inside
  const bsPoor = makeRigFromLib("Back Sheath", "poor", {}, "bs1");
  const sword = { id: "sw1", name: "Двуручный меч", type: "weapon", system: { weight: 4, weaponClass: "melee" } };
  const actorEmptyBs = makeDerivedActor({ items: [bsPoor, sword], ag: 40 });
  const actorLoadedBs = makeDerivedActor({
    items: [bsPoor, sword],
    stowage: { sw1: "bs1:s:0:0" },
    ag: 40
  });
  assert.equal(actorEmptyBs.system.movement.move, 8);
  assert.equal(actorEmptyBs.system.movement.charge, 12);
  assert.equal(actorEmptyBs.system.movement.run, 24);
  assert.equal(actorLoadedBs.system.movement.charge, 8, "Loaded Poor.Q Back Sheath drops Charge to Full Move");
  assert.equal(actorLoadedBs.system.movement.run, 12, "Loaded Poor.Q Back Sheath drops Run to Charge");
});

test("Starting gear-to-mod exchange rules (DoomBC Core p.23) enforce eligibility, anti-exploit limits, and skip exchanged items on grant", async () => {
  assert.equal(GEAR_MOD_EXCHANGE_COUNT, 3);
  assert.equal(GEAR_MOD_EXCHANGE_MAX_RARITY, 2);

  // Eligibility checks
  assert.equal(isExchangeableStartingGear("Bolter (Good.Q)").ok, true);
  assert.equal(isExchangeableStartingGear("Skitarii War Plate (нельзя поменять)").ok, false);
  assert.equal(isExchangeableStartingGear("6 модификаций для оружия (до R2)", { kind: "weaponMod", qty: 6 }).ok, false);
  assert.equal(isExchangeableStartingGear("4 модификации для брони (до R2)", { kind: "armorMod", qty: 4 }).ok, false);
  assert.equal(isExchangeableStartingGear("5 модификаций или Систем для брони (до R3)", { kind: "system", qty: 5 }).ok, false);
  assert.equal(isExchangeableStartingGear("4 магазина болтов до R2", { kind: "ammo", qty: 4 }).ok, false);
  assert.equal(isExchangeableStartingGear("+2 очка стартового снаряжения").ok, false);
  assert.equal(isExchangeableStartingGear("Mechanicum Implants").ok, false);

  // Multi-weapon request allows per-weapon exchange; cheap gear bundle caps at 1 exchange (anti-exploit)
  assert.equal(isExchangeableStartingGear("2 любых рукопашных оружия R1 (Best.Q)", { kind: "melee", qty: 2 }).maxQty, 2);
  assert.equal(isExchangeableStartingGear("5 элементов Снаряжения/Инструментов до R1", { kind: "gear", qty: 5 }).maxQty, 1);

  // Sanitization
  const fakePlan = {
    resolved: ["Laspistol", "Skitarii War Plate (нельзя поменять)", "2 любых рукопашных оружия R1", "3 модификации для оружия (до R2)"],
    requests: [
      { index: 2, kind: "melee", qty: 2 },
      { index: 3, kind: "weaponMod", qty: 3 }
    ]
  };
  const clean = sanitizeGearExchanges({ 0: 5, 1: 1, 2: 2, 3: 1, 99: 1 }, fakePlan);
  assert.deepEqual(clean, { 0: 1, 2: 2 });
  assert.equal(totalGearExchangedCount(clean), 3);

  // End-to-end _grantCreationGear skips exchanged starting items and emits ⇄ marker in chat
  const createdItems = [];
  const chatMessages = [];
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  try {
    const fakePack = {
      collection: "warhammer-dbc.weapons",
      async getIndex() {
        return [
          { _id: "w1", name: "Laspistol / Лазпистолет" },
          { _id: "w2", name: "Knife / Нож" }
        ];
      },
      async getDocument(id) {
        if (id === "w1") return { id: "w1", name: "Laspistol / Лазпистолет", type: "weapon", toObject: () => ({ name: "Laspistol / Лазпистолет", type: "weapon", system: {} }) };
        if (id === "w2") return { id: "w2", name: "Knife / Нож", type: "weapon", toObject: () => ({ name: "Knife / Нож", type: "weapon", system: {} }) };
        return null;
      }
    };
    globalThis.game = {
      packs: new Map([["warhammer-dbc.weapons", fakePack]])
    };
    globalThis.ChatMessage = {
      getWhisperRecipients: () => [],
      create: (payload) => chatMessages.push(payload)
    };
    const fakeSheet = Object.assign(Object.create(GearGrantCreationMixin.prototype), {
      actor: {
        name: "Ренегат Тест",
        items: [],
        async createEmbeddedDocuments(_type, arr) { createdItems.push(...arr); return arr; }
      },
      _splitTopLevel(str) { return String(str || "").split(",").map(s => s.trim()).filter(Boolean); }
    });
    await fakeSheet._grantCreationGear({
      race: { label: "Человек", gear: "" },
      arch: { name: "Боец", gear: "Laspistol, Knife" },
      gearPicks: [],
      gearLibraryPicks: new Map(),
      gearExchanges: { 0: 1 } // exchange Laspistol (index 0) for 3 mods; keep Knife (index 1)
    });
    assert.equal(createdItems.length, 1);
    assert.equal(createdItems[0].name, "Knife / Нож");
    assert.ok(/⇄\s*(?:Лазпистолет|Laspistol)/i.test(chatMessages[0].content));
    assert.ok(chatMessages[0].content.includes("обменено на 3 мод. ≤R2"));
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("Sheet-level executeActorGearModExchange trades 1 item for up to 3 mods ≤ R2, installs mods, and handles stacks safely", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const prevFoundry = globalThis.foundry;
  try {
    globalThis.foundry = { utils: { deepClone: o => structuredClone(o) } };
    globalThis.game = { user: { isGM: true }, packs: new Map() };
    const chats = [];
    globalThis.ChatMessage = { create: async (p) => chats.push(p) };

    const items = [
      { id: "wpn1", name: "Лазпистолет", type: "weapon", system: { quality: "common" }, flags: { "warhammer-dbc": { creationGear: true } } },
      { id: "wpn2", name: "Болтер", type: "weapon", system: { quality: "good" } },
      { id: "warplate", name: "Skitarii War Plate", type: "armor", system: {} },
      { id: "stk1", name: "Фонарик", type: "gear", system: { quantity: 3 }, async update(p) { this.system.quantity = p["system.quantity"]; } }
    ];
    // Снимки встроенных документов и проверка фактического удаления нужны для отката обмена.
    for (const item of items) {
      item.toObject = () => structuredClone({
        _id: item.id, name: item.name, type: item.type, system: item.system, flags: item.flags
      });
    }
    items.get = (id) => items.find(i => i.id === id && !deletedIds.includes(id));
    items.has = (id) => Boolean(items.get(id));

    const deletedIds = [];
    const createdDocs = [];
    const actorUpdates = [];
    const actor = {
      id: "a1",
      name: "Аколит",
      isOwner: true,
      items,
      flags: { "warhammer-dbc": { stowage: { wpn1: "rig1:s:0:0" } } },
      system: { race: "human", alignment: "loyalist" },
      getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
      async update(p) { actorUpdates.push(p); },
      async deleteEmbeddedDocuments(_t, ids) { deletedIds.push(...ids); },
      async createEmbeddedDocuments(_t, docs) { createdDocs.push(...docs); return docs; }
    };

    assert.equal(isExchangeableActorItem(items[0]), true);
    assert.equal(isExchangeableActorItem(items[2]), false, "Skitarii War Plate cannot be exchanged");

    const modR1 = { id: "m1", name: "Прицел Красная Точка", type: "weaponMod", system: { availability: 1 } };
    const modR2 = { id: "m2", name: "Глушитель", type: "weaponMod", system: { availability: 2 } };
    const modR3 = { id: "m3", name: "Запретный Мод R3", type: "weaponMod", system: { availability: 3 } };

    // Rejects rarity > R2
    const badRarity = await executeActorGearModExchange(actor, {
      itemId: "wpn1",
      mods: [{ ref: "weapon-mods|m3", doc: modR3 }]
    });
    assert.equal(badRarity.ok, false);

    // Rejects > 3 mods
    const tooMany = await executeActorGearModExchange(actor, {
      itemId: "wpn1",
      mods: [
        { ref: "weapon-mods|m1", doc: modR1 },
        { ref: "weapon-mods|m2", doc: modR2 },
        { ref: "weapon-mods|m1", doc: modR1 },
        { ref: "weapon-mods|m2", doc: modR2 }
      ]
    });
    assert.equal(tooMany.ok, false);

    // Valid exchange: deletes wpn1, cleans stowage flag, creates 2 mods installed on wpn2
    const okRes = await executeActorGearModExchange(actor, {
      itemId: "wpn1",
      mods: [
        { ref: "weapon-mods|m1", doc: modR1, targetId: "wpn2" },
        { ref: "weapon-mods|m2", doc: modR2, targetId: "" }
      ]
    });
    assert.equal(okRes.ok, true);
    assert.deepEqual(deletedIds, ["wpn1"]);
    assert.equal(items.has("wpn1"), false);
    assert.equal(actorUpdates.some(u => "flags.warhammer-dbc.stowage.-=wpn1" in u), true);
    assert.equal(createdDocs.length, 2);
    assert.equal(createdDocs[0].system.installedOn, "wpn2");
    assert.equal(createdDocs[1].system.installedOn, "");
    assert.equal(chats.length, 1);

    // Stacked gear item decrements quantity instead of deleting whole stack
    const stackRes = await executeActorGearModExchange(actor, {
      itemId: "stk1",
      mods: [{ ref: "weapon-mods|m1", doc: modR1, targetId: "wpn2" }]
    });
    assert.equal(stackRes.ok, true);
    assert.equal(items[3].system.quantity, 2);
    assert.equal(deletedIds.includes("stk1"), false);
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
    globalThis.foundry = prevFoundry;
  }
});

test("Templates and CSS invariants for rig manager and gear mod exchange hold cleanly", () => {
  for (const rel of ["templates/apps/rig-manager.hbs", "templates/apps/gear-mod-exchange.hbs", "templates/item/parts/gear.hbs"]) {
    const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = text.split(/\r?\n/).length;
    assert.ok(lines < 300, `${rel} should stay < 300 LOC (got ${lines})`);
    assert.equal(text.includes("{{{"), false, `${rel} must contain zero raw {{{ XSS sinks`);
  }
  const rigCss = fs.readFileSync(path.join(ROOT, "styles/ui/rig-manager.css"), "utf8");
  assert.equal(/backdrop-filter\s*:/i.test(rigCss), false, "rig-manager.css must contain zero backdrop-filter");
  const cgCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-chargen.css"), "utf8");
  assert.equal(/backdrop-filter\s*:/i.test(cgCss), false, "cog-chargen.css must contain zero backdrop-filter");
});
