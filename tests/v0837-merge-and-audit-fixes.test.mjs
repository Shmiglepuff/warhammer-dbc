import test from "node:test";
import assert from "node:assert/strict";

import { templateSuccesses, failQuality } from "../module/constants/bio-lab.mjs";
import { doneKey } from "../module/apps/gm-console/sockets.mjs";
import { computeProtectorateSnapshot } from "../module/apps/protectorate/snapshot.mjs";
import { renderSystemPill } from "../module/apps/campaign/shared-ui.mjs";
import { computeBarterDeal } from "../module/constants/trade-barter.mjs";
import {
  assessDealCommitAccess,
  precheckDealResources,
  executeDealCommit,
  executeContractFulfill
} from "../module/apps/trade/deal-commit.mjs";
import { LOCATION_TO_ARMOR } from "../module/combat/damage/absorption.mjs";
import { getCriticalEffect } from "../module/constants/critical-tables.mjs";
import { mergeWeaponPropEntries } from "../module/combat/weapon-mods.mjs";
import { extractGearRequests } from "../module/sheets/character/creation/gear-grant/plan.mjs";
import { creationGearDocAllowed } from "../module/sheets/character/creation/gear-rules.mjs";
import { EQUIPMENT_ITEM_DEFAULTS } from "../module/data/defaults/items-equipment.mjs";
import { makeCharacterActorDefaults } from "../module/data/defaults/actors-character.mjs";
import { VOID_VEHICLE_ITEM_DEFAULTS } from "../module/data/defaults/items-void-vehicle.mjs";
import { SkillsGrantCreationMixin } from "../module/sheets/character/creation/skills-grant.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { DRUKHARI_GEAR } from "../module/constants/drukhari-gear.mjs";

test("bio-lab: templateSuccesses accepts size=0 and failQuality supports haemonculi option", () => {
  assert.equal(templateSuccesses("good", 2, 0), 100);
  assert.equal(templateSuccesses("best", 2, 0), 200);
  assert.equal(templateSuccesses("good", 2, 1), 200);
  assert.equal(failQuality("best", { haemonculi: false }), "good");
  assert.equal(failQuality("best", { haemonculi: true }), "common");
  assert.equal(failQuality("good", { haemonculi: true }), "common");
});

test("gm-console: doneKey escapes dotted actor UUIDs for Foundry flags", () => {
  assert.equal(doneKey("Actor.abc123"), "Actor_abc123");
  assert.equal(doneKey("Scene.s1.Token.t2.Actor.a3"), "Scene_s1_Token_t2_Actor_a3");
});

test("protectorate & campaign: non-RT modes skip Imperial Tithe and hidden systems stay masked for players", () => {
  const sys = {
    id: "sys1",
    name: "Холодный Мир",
    bodies: [{
      id: "b1",
      name: "Планета Альфа",
      bodyType: "planet",
      worldClass: "hive",
      hasPop: true,
      owner: "Династия",
      tithe: "exactis",
      improvements: [{ key: "mining", level: 2, active: true }]
    }]
  };
  const rtSnap = computeProtectorateSnapshot({
    systems: [sys],
    state: { dynasty: "Династия", campaign: { mode: "rogueTrader" } }
  });
  const wbSnap = computeProtectorateSnapshot({
    systems: [sys],
    state: { dynasty: "Династия", campaign: { mode: "warband" } }
  });
  const rtTitheSum = Object.values(rtSnap.breakdown.tithe || {}).reduce((s, v) => s + v, 0);
  const wbTitheSum = Object.values(wbSnap.breakdown.tithe || {}).reduce((s, v) => s + v, 0);
  assert.ok(rtTitheSum >= 0);
  assert.equal(wbTitheSum, 0, "Warband mode must not pay Imperial Tithe");

  const prevGame = globalThis.game;
  try {
    globalThis.game = {
      user: { isGM: false },
      actors: {
        get: (id) => id === "sec1" ? { id: "sec1", type: "starSystem", name: "Секретная Система", visible: false, testUserPermission: () => false } : null
      }
    };
    const pill = renderSystemPill("sec1");
    assert.ok(!pill.includes("Секретная Система"), "Hidden system name must not leak to non-GM players");
    assert.ok(pill.includes("Скрытая система"));
  } finally {
    globalThis.game = prevGame;
  }
});

test("trade: computeBarterDeal prefers authoritative currency rate over tampered lot.ocPerUnit", () => {
  const deal = computeBarterDeal({
    marketKey: "imperial_factorum",
    offerLots: [{
      id: "c1", kind: "currency", name: "Трон Гельт",
      currencyKey: "thrones", ocPerUnit: 10000, qty: 10
    }],
    wantLots: []
  });
  assert.ok(deal.offerEffective <= 10, `Expected <= 10 OC, got ${deal.offerEffective}`);
});

test("trade: assessDealCommitAccess allows bullion >= 10 without ship; precheck & execute aggregate duplicate item IDs", async () => {
  const pc = {
    id: "pc1", name: "Торговец", isOwner: true,
    system: { wallet: { thrones: 100 } },
    items: new Map([
      ["it1", { id: "it1", name: "Патроны", type: "ammo", system: { quantity: 5 } }],
      ["sw1", { id: "sw1", name: "Меч", type: "weapon", system: {} }]
    ]),
    updatedItems: [], deletedItems: [], createdItems: [], walletUpdates: [],
    async updateEmbeddedDocuments(_t, arr) { this.updatedItems.push(...arr); },
    async deleteEmbeddedDocuments(_t, arr) { this.deletedItems.push(...arr); },
    async createEmbeddedDocuments(_t, arr) { this.createdItems.push(...arr); },
    async update(u) { this.walletUpdates.push(u); }
  };
  const access = assessDealCommitAccess({
    dealRecord: {
      offerLots: [],
      wantLots: [{ kind: "currency", currencyKey: "aurite", currencyTier: "bullion", qty: 10 }]
    },
    ship: null, pc, recip: pc, user: { isGM: true }
  });
  assert.equal(access.needsShip, false);
  assert.equal(access.needsRecip, true);
  assert.equal(access.canCommitDirectly, true);

  // Non-stackable item without quantity cannot be sold with qty 999
  const badQty = precheckDealResources({
    dealRecord: { offerLots: [{ actorItemId: "sw1", qty: 999 }] },
    pc
  });
  assert.equal(badQty.ok, false);

  // Duplicate actorItemId across 2 offer lots aggregates cleanly (2 + 2 = 4 from stack of 5 -> 1 left, single update)
  const dealRecord = {
    offerLots: [
      { actorItemId: "it1", qty: 2 },
      { actorItemId: "it1", qty: 2 }
    ],
    wantLots: []
  };
  const res = await executeDealCommit({
    dealRecord,
    computedDeal: { market: { short: "Порт" }, offerItems: [], wantItems: [], offerEffective: 4, wantEffective: 0, surplus: 4 },
    ship: null, pc, recip: pc, requester: { isGM: true }, postChat: false
  });
  assert.equal(res.ok, true);
  assert.deepEqual(pc.updatedItems, [{ _id: "it1", "system.quantity": 1 }]);
  assert.deepEqual(pc.deletedItems, []);

  // executeContractFulfill refuses silently dropping ship/currency rewards when no editable target exists
  const badContract = await executeContractFulfill({
    contract: { title: "Контракт", rewardItems: [{ kind: "currency", currencyKey: "thrones", qty: 50 }] },
    ship: null, recip: null, requester: { isGM: true }
  });
  assert.equal(badContract.ok, false);
});

test("combat: leg hit location aliases resolve armor & critical tables, and alternate weapon profiles keep quality props", () => {
  assert.equal(LOCATION_TO_ARMOR["Л. Нога"], "leftLeg");
  assert.equal(LOCATION_TO_ARMOR["П. Нога"], "rightLeg");
  assert.equal(LOCATION_TO_ARMOR["Левая нога"], "leftLeg");
  assert.equal(LOCATION_TO_ARMOR["Правая нога"], "rightLeg");
  assert.ok(getCriticalEffect("impact", "Л. Нога", 3));
  assert.ok(getCriticalEffect("impact", "Левая нога", 3));

  const weapon = {
    type: "weapon",
    name: "Lasgun",
    system: {
      quality: "good",
      weaponClass: "basic",
      weaponProps: [{ key: "reliable" }],
      qualityPropChoice: ""
    }
  };
  const altSource = { type: weapon.type, name: weapon.name, system: { ...weapon.system, weaponProps: [{ key: "overcharge" }] } };
  const merged = mergeWeaponPropEntries(altSource, null, null);
  assert.ok(merged.some(p => p.key === "overcharge"));
});

test("chargen & data schemas: Kabal of the Severed, Vaul Seekers, drukhariCombat, Skyboard, Frozen Stars, v14 defaults & numeric coercion", () => {
  // 1. Kabal of the Severed implant picker + Vaul Seekers "Любой предмет до R4" -> kind "any"
  const reqs = extractGearRequests([
    "Имплант левой руки до R1 (Best.Q; Кабал Отсечённых)",
    "Любой предмет до R4 (Искатели Ваула)"
  ]);
  assert.equal(reqs.length, 2);
  assert.equal(reqs[0].kind, "implant");
  assert.equal(reqs[0].rarity, 1);
  assert.equal(reqs[1].kind, "any");
  assert.equal(reqs[1].rarity, 4);

  // 2. drukhariCombat scopedFilter permits non-psychic Aeldari weapon for Drukhari
  const eldarBlade = {
    name: "Shuriken Pistol",
    type: "weapon",
    folder: ["Аэльдари", "Оружие"],
    system: { availability: 1, eldar: true, weaponProps: [] }
  };
  assert.equal(
    creationGearDocAllowed(eldarBlade, { kind: "weapons", rarity: 2, scopedFilter: "drukhariCombat" }, { raceKey: "drukhari" }),
    true
  );

  // 3. Skyboard exists in DRUKHARI_GEAR
  assert.ok(DRUKHARI_GEAR.some(g => /Скайборд Геллиона/i.test(g.name)));

  // 4. Frozen Stars nested parens skill does not split at '/' inside '(Votann/Demiurge)'
  const sheetStub = Object.assign(Object.create(SkillsGrantCreationMixin.prototype), {
    _splitTopLevel: (s) => String(s || "").split(",").map(x => x.trim()).filter(Boolean),
    _ruSkills: (s) => s
  });
  const plan = sheetStub._buildCreationSkillPlan({
    race: { skills: "" },
    arch: { skills: "" },
    extraSkills: ["Forbidden Lore (Xenos (Votann/Demiurge))+20"]
  });
  assert.equal(plan.choices.length, 0);
  assert.ok(plan.fixed.includes("Forbidden Lore (Xenos (Votann/Demiurge))+20"));

  // 5. Foundry v14 TypeDataModel schema fields present
  assert.equal("drukhari" in EQUIPMENT_ITEM_DEFAULTS.drug, true);
  assert.equal("eldar" in EQUIPMENT_ITEM_DEFAULTS.drug, true);
  assert.equal("slug" in EQUIPMENT_ITEM_DEFAULTS.tool, true);
  assert.equal("drukhari" in EQUIPMENT_ITEM_DEFAULTS.cybernetic, true);
  assert.equal("drukhari" in EQUIPMENT_ITEM_DEFAULTS.implant, true);
  assert.equal("homeworldAutoApply" in makeCharacterActorDefaults().bio, true);
  assert.equal("sizeModHit" in VOID_VEHICLE_ITEM_DEFAULTS.vehicleTrait.effects, true);
  assert.equal("rangedHitPenalty" in VOID_VEHICLE_ITEM_DEFAULTS.vehicleTrait.effects, true);

  // 6. Numeric coercion in prepareCharacterData prevents string concatenation on charBonuses/charValueBonuses
  const charSys = makeCharacterActorDefaults();
  charSys.characteristics.ws.base = 30;
  charSys.characteristics.s.base = 30;
  const actor = {
    type: "character",
    name: "Test",
    system: charSys,
    items: [
      {
        id: "t1", name: "Stringy Trait", type: "trait",
        system: {
          effects: {
            charBonuses: [{ stat: "ws", value: "2" }],
            charValueBonuses: [{ stat: "s", value: "5" }]
          }
        }
      }
    ],
    effects: []
  };
  prepareCharacterData(actor);
  assert.equal(typeof actor.system.characteristics.ws.bonus, "number");
  assert.equal(actor.system.characteristics.ws.bonus, 5);
  assert.equal(actor.system.characteristics.s.total, 35);
});
