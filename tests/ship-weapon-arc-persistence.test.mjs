// tests/ship-weapon-arc-persistence.test.mjs
// Регрессионные тесты сохранности секторов орудий корабля (system.weapon.arc):
//  1) world-sync никогда не затирает weapon.arc (инварианты config.mjs + diffItemPatch/planActorSync);
//  2) WarhammerSystemModel.cleanData / LooseSchemaField не протекают плоскими dot-ключами ("weapon.range");
//  3) item-manual-fields отслеживает все синхронизируемые статы орудия (вкл. minRange/magazine), но не weapon.arc;
//  4) pickDefaultWeaponArc корректно подбирает дугу по Location Requirements и единственному свободному слоту;
//  5) buildBlueprint выделяет орудия без позиции отдельно от ангаров (looseGuns / looseGunsCount / looseBays).

import test from "node:test";
import assert from "node:assert/strict";

import { ACTOR_SYNC_KEYS, COMPONENT_WEAPON_DEF_KEYS } from "../module/seed/world-sync/config.mjs";
import { loadCanonicalCatalog, planActorSync } from "../module/seed/world-sync.mjs";
import { ITEM_MODELS } from "../module/data/models.mjs";
import { collectManualFieldsFromUpdate, TRACKED_WEAPON_SUBKEYS } from "../module/helpers/item-manual-fields.mjs";
import { parseWeaponLocationArcs, pickDefaultWeaponArc } from "../module/constants/ship.mjs";
import { buildBlueprint } from "../module/sheets/ship-blueprint.mjs";
import { KIND_LABELS } from "../module/sheets/ship/constants.mjs";

test("1. world-sync invariants: component sync never overwrites whole weapon object or weapon.arc", async () => {
  assert.equal(ACTOR_SYNC_KEYS.component.includes("weapon"), false, "ACTOR_SYNC_KEYS.component must NOT contain whole 'weapon'");
  assert.equal(COMPONENT_WEAPON_DEF_KEYS.includes("arc"), false, "COMPONENT_WEAPON_DEF_KEYS must NOT contain 'arc'");

  const catalog = await loadCanonicalCatalog();
  const ship = {
    name: "Первый Полумрак",
    type: "ship",
    system: {},
    items: [
      {
        id: "w-lance",
        name: "Лэнс-батарея «Дыхание дракона»",
        type: "component",
        img: "icons/svg/item-bag.svg",
        system: {
          kind: "weapon",
          voidId: "weapon-dragon-s-breath-lance-battery",
          power: 1,
          space: 1,
          sp: 1,
          weapon: { wType: "macrobattery", strength: 1, damage: "1d10", crit: 1, range: 1, minRange: 9, magazine: 9, arc: "prow" }
        }
      },
      {
        id: "w-grapple",
        name: "Гарпунные орудия",
        type: "component",
        img: "icons/svg/item-bag.svg",
        system: {
          kind: "weapon",
          voidId: "weapon-grapple-cannon",
          power: 1,
          space: 1,
          sp: 1,
          weapon: { wType: "other", strength: 1, damage: "1d10", crit: 1, range: 2, arc: "port" }
        }
      }
    ]
  };

  const plan = planActorSync(ship, catalog);
  assert.equal(plan.itemUpdates.length, 2, "Both matched weapons should receive stat updates");
  for (const upd of plan.itemUpdates) {
    assert.equal("system.weapon" in upd, false, "Patch must never replace whole system.weapon");
    assert.equal("system.weapon.arc" in upd, false, "Patch must never touch system.weapon.arc");
  }
  const grappleUpd = plan.itemUpdates.find(u => u._id === "w-grapple");
  assert.equal(grappleUpd["system.weapon.wType"], "macrobattery");
  assert.equal(grappleUpd["system.weapon.strength"], 0);
});

test("2. WarhammerSystemModel.cleanData does not leak literal known dot-notation keys", () => {
  const cleaned = ITEM_MODELS.component.cleanData(
    { "weapon.range": 6, "weapon.strength": 4, legacyUnknownFlag: 42 },
    { partial: true }
  );
  assert.equal("weapon.range" in cleaned, false, "Known dot-key 'weapon.range' must not leak as literal top-level key");
  assert.equal("weapon.strength" in cleaned, false, "Known dot-key 'weapon.strength' must not leak as literal top-level key");
  assert.equal(cleaned.legacyUnknownFlag, 42, "True unknown top-level keys remain preserved");
});

test("3. item-manual-fields tracks all synced weapon def subkeys (incl. minRange/magazine) but ignores weapon.arc", () => {
  for (const k of COMPONENT_WEAPON_DEF_KEYS) {
    assert.equal(TRACKED_WEAPON_SUBKEYS.has(k), true, `TRACKED_WEAPON_SUBKEYS should include '${k}'`);
  }
  assert.equal(TRACKED_WEAPON_SUBKEYS.has("arc"), false, "weapon.arc is runtime slot state, not a library static field");

  const item = {
    type: "component",
    _source: {
      system: {
        weapon: { wType: "macrobattery", strength: 3, damage: "1d10+6", crit: 2, range: 4, minRange: 0, magazine: 0, arc: "" }
      }
    },
    flags: {}
  };

  assert.equal(collectManualFieldsFromUpdate(item, { "system.weapon.arc": "prow" }), null);
  const tracked = collectManualFieldsFromUpdate(item, { "system.weapon.minRange": 2, "system.weapon.magazine": 6, "system.weapon.arc": "star" });
  assert.deepEqual(tracked, ["weapon.magazine", "weapon.minRange"]);
});

test("4. parseWeaponLocationArcs & pickDefaultWeaponArc assign valid free slots cleanly", () => {
  assert.deepEqual(parseWeaponLocationArcs({ shipProps: [{ key: "locationReq", value: "Н" }] }), ["prow"]);
  assert.deepEqual(parseWeaponLocationArcs({ aspects: "Location Requirements: ЛБ, ПБ. Broadside." }), ["port", "star"]);

  const hull = { id: "h1", type: "component", system: { kind: "hull", hull: { weaponCapacity: "Н1, ПБ2, ЛБ2" } } };
  const prowLance = { type: "component", system: { kind: "weapon", shipProps: [{ key: "locationReq", value: "Н" }], weapon: { wType: "lance", arc: "" } } };
  const broadsideGun = { type: "component", system: { kind: "weapon", aspects: "Location Requirements: ЛБ/ПБ", weapon: { wType: "macrobattery", arc: "" } } };
  const unrestrictedGun = { type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "" } } };
  const hangarBay = { type: "component", system: { kind: "weapon", shipProps: [{ key: "locationReq", value: "ЛБ, ПБ" }], weapon: { wType: "bay", arc: "" } } };

  const emptyShip = { items: [hull] };
  assert.equal(pickDefaultWeaponArc(emptyShip, prowLance), "prow", "Single Location Requirements (Н) auto-slots into prow");
  assert.equal(pickDefaultWeaponArc(emptyShip, broadsideGun), "port", "Broadside Location Requirements picks first free broadside");
  assert.equal(pickDefaultWeaponArc(emptyShip, unrestrictedGun), "", "Unrestricted gun does not guess across multiple free arcs");
  assert.equal(pickDefaultWeaponArc(emptyShip, hangarBay), "", "Hangar bays do not auto-consume weapon arcs");

  // Fill prow + both port + 1 starboard → only starboard remains free.
  const almostFullShip = {
    items: [
      hull,
      { id: "g1", type: "component", system: { kind: "weapon", weapon: { wType: "lance", arc: "prow" } } },
      { id: "g2", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } },
      { id: "g3", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } },
      { id: "g4", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "star" } } }
    ]
  };
  assert.equal(pickDefaultWeaponArc(almostFullShip, prowLance), "", "Full prow slot returns empty");
  assert.equal(pickDefaultWeaponArc(almostFullShip, broadsideGun), "star", "Port full → picks free starboard");
  assert.equal(pickDefaultWeaponArc(almostFullShip, unrestrictedGun), "star", "Only one arc has free slot → picks it");
});

test("5. buildBlueprint exposes looseGuns / looseGunsCount separately from hangar bays while preserving loose", () => {
  const ship = {
    id: "ship1",
    name: "Первый Полумрак",
    type: "ship",
    system: { shipType: "cruiser" },
    flags: {},
    items: [
      { id: "h1", name: "Тиран", type: "component", system: { kind: "hull", hull: { weaponCapacity: "Н1, ПБ2, ЛБ2" } } },
      { id: "w1", name: "Дыхание дракона", type: "component", system: { kind: "weapon", weapon: { wType: "lance", arc: "" } } },
      { id: "w2", name: "Молот Черепов", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } },
      { id: "b1", name: "Посадочная палуба", type: "component", system: { kind: "weapon", weapon: { wType: "bay", arc: "" } } }
    ]
  };
  const arcs = { prow: { max: 1 }, port: { max: 2 }, star: { max: 2 } };
  const bp = buildBlueprint(ship, KIND_LABELS, null, arcs);
  assert.equal(bp.looseGunsCount, 1);
  assert.equal(bp.looseGuns.length, 1);
  assert.equal(bp.looseGuns[0].id, "w1");
  assert.equal(bp.looseBays.length, 1);
  assert.equal(bp.looseBays[0].id, "b1");
  assert.equal(bp.loose.length, 2, "Legacy bp.loose remains union of unassigned guns and bays");
});
