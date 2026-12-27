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
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { buildBlueprint } from "../module/sheets/ship-blueprint.mjs";
import { collectShipyardCandidates } from "../module/sheets/ship/shipyard.mjs";
import { planShipAutoRepair } from "../module/boot/ship-repair.mjs";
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

test("6. Stored components (system.stored=true) are ignored by prepareShipData and buildBlueprint", () => {
  const ship = {
    id: "ship-hold",
    name: "Тестовый крейсер",
    type: "ship",
    system: {
      shipType: "cruiser",
      spMax: 50,
      hullIntegrity: { value: 60 },
      crew: { population: 100, morale: 100, rating: "Компетентный" }
    },
    flags: {},
    items: [
      { id: "h1", name: "Тиран", type: "component", system: { kind: "hull", sp: 30, hull: { spaceMax: 40, powerGen: 50, hullIntegrity: 60, weaponCapacity: "Н1, ПБ2, ЛБ2" }, chars: { speed: 5, manoeuvrability: 10, detection: 10, voidShields: 1, armour: 18, turretRating: 2 } } },
      { id: "w-on", name: "Носовой лэнс", type: "component", system: { kind: "weapon", power: 10, space: 5, sp: 4, weapon: { wType: "lance", arc: "prow", strength: 2, damage: "1d10+4", crit: 3, range: 6 } } },
      { id: "w-stored", name: "Запасная макробатарея", type: "component", system: { kind: "weapon", stored: true, power: 15, space: 10, sp: 8, weapon: { wType: "macrobattery", arc: "", strength: 4, damage: "1d10+3", crit: 4, range: 6 } } },
      { id: "sh-stored", name: "Запасной щит", type: "component", system: { kind: "voidShield", stored: true, power: 12, space: 4, sp: 6, modChar: "voidShields", modValue: 2 } }
    ]
  };
  prepareShipData(ship, ship.system);
  assert.equal(ship.system.derived.power.used, 10, "Stored components consume 0 power");
  assert.equal(ship.system.derived.space.used, 5, "Stored components consume 0 space");
  assert.equal(ship.system.derived.sp.spent, 34, "Stored components consume 0 SP");
  assert.equal(ship.system.derived.chars.voidShields, 1, "Stored shields add 0 VS");
  assert.equal(ship.system.derived.wc.unassigned, 0, "Stored weapons do not count as unassigned active weapons");

  const bp = buildBlueprint(ship, KIND_LABELS, null, { prow: { max: 1 }, port: { max: 2 }, star: { max: 2 } });
  assert.equal(bp.looseGunsCount, 0, "Stored weapon does not appear in blueprint looseGuns");
  assert.equal(bp.pins.some(p => p.id === "w-stored" || p.id === "sh-stored"), false, "Stored components have no blueprint pins");
});

test("7. collectShipyardCandidates lists ONLY existing onboard/Hold components matching kind & arc rules", () => {
  const ship = {
    id: "ship-yd",
    name: "Первый Полумрак",
    type: "ship",
    system: { shipType: "cruiser" },
    items: [
      { id: "h1", name: "Тиран", type: "component", system: { kind: "hull", hull: { shipType: "cruiser", spaceMax: 60 } } },
      { id: "w-assigned", name: "Уже на носу", type: "component", system: { kind: "weapon", weapon: { wType: "lance", arc: "prow" } } },
      { id: "w-loose-prow", name: "Дыхание дракона", type: "component", system: { kind: "weapon", hulls: "Крейсеры", shipProps: [{ key: "locationReq", value: "Н" }], weapon: { wType: "lance", arc: "" } } },
      { id: "w-stored-broad", name: "Молот Черепов", type: "component", system: { kind: "weapon", stored: true, hulls: "Крейсеры", weapon: { wType: "macrobattery", arc: "" } } },
      { id: "w-stored-bay", name: "Ангарный отсек", type: "component", system: { kind: "weapon", stored: true, weapon: { wType: "bay", arc: "" } } },
      { id: "dr-stored", name: "Плазменный двигатель", type: "component", system: { kind: "drive", stored: true, hulls: "Крейсеры" } },
      { id: "dr-installed", name: "Текущий двигатель", type: "component", system: { kind: "drive", stored: false } }
    ]
  };

  const prowCands = collectShipyardCandidates(ship, { kind: "weapon", arc: "prow" });
  assert.deepEqual(prowCands.map(c => c.id), ["w-loose-prow", "w-stored-broad"], "Only unassigned + stored non-bay weapons appear; already-assigned and bays excluded");
  assert.equal(prowCands[0].fit, true);
  assert.equal(prowCands[0].sourceLabel, "без позиции");
  assert.equal(prowCands[1].sourceLabel, "в трюме");

  const portCands = collectShipyardCandidates(ship, { kind: "weapon", arc: "port" });
  assert.equal(portCands[0].id, "w-stored-broad", "Compatible broadside sorts before prow-only lance on port slot");
  assert.equal(portCands[1].id, "w-loose-prow");
  assert.equal(portCands[1].fit, false, "Prow-only weapon marked nofit on port arc");
  assert.ok(portCands[1].arcWarn.includes("Нос"));

  const driveCands = collectShipyardCandidates(ship, { kind: "drive" });
  assert.deepEqual(driveCands.map(c => c.id), ["dr-stored"], "Only stored drives appear for drive slot");

  const emptyWarp = collectShipyardCandidates(ship, { kind: "warp" });
  assert.equal(emptyWarp.length, 0, "Empty Hold for kind returns 0 items (never spawns Compendium)");
});

test("8. planShipAutoRepair links player ships/tokens and symmetrically restores unassigned weapon arcs", () => {
  const twilight = {
    id: "FMXYAr5Kw5e1qSqW",
    name: "Первый Полумрак",
    type: "ship",
    ownership: { default: 3 },
    prototypeToken: { actorLink: false },
    system: { shipRelation: "player", shipType: "cruiser" },
    items: [
      { id: "hull", name: "Тиран", type: "component", system: { kind: "hull", hull: { weaponCapacity: "Н1, ПБ2, ЛБ2" } } },
      { id: "lance", name: "Лэнс-батарея «Дыхание дракона»", type: "component", system: { kind: "weapon", shipProps: [{ key: "locationReq", value: "Н" }], weapon: { wType: "lance", arc: "" } } },
      { id: "m1", name: "Бомбардировочное орудие «Молот Черепов»", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "" } } },
      { id: "m2", name: "Бомбардировочное орудие «Молот Черепов»", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "" } } },
      { id: "g1", name: "Гарпунные орудия", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "" } } },
      { id: "g2", name: "Гарпунные орудия", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "" } } },
      { id: "spare", name: "Запасная пушка в трюме", type: "component", system: { kind: "weapon", stored: true, weapon: { wType: "macrobattery", arc: "" } } }
    ]
  };
  const tokens = [
    { sceneId: "sc1", sceneName: "Сумеречный Крюк", id: "t1", actorId: "FMXYAr5Kw5e1qSqW", actorLink: false },
    { sceneId: "sc2", sceneName: "Улей Зайрокс", id: "t2", actorId: "FMXYAr5Kw5e1qSqW", actorLink: false }
  ];

  const plan = planShipAutoRepair(twilight, tokens);
  assert.equal(plan.linkPrototype, true);
  assert.equal(plan.tokenLinks.length, 2);
  assert.equal(plan.weaponUpdates.length, 5, "All 5 installed weapons assigned; spare stored weapon untouched");
  const byId = Object.fromEntries(plan.weaponUpdates.map(u => [u._id, u.arc]));
  assert.equal(byId.lance, "prow", "Location Requirements: Н goes to prow");
  assert.notEqual(byId.m1, byId.m2, "Duplicate Skullhammer cannons split symmetrically across port & star");
  assert.notEqual(byId.g1, byId.g2, "Duplicate Grapple cannons split symmetrically across port & star");
  assert.equal("spare" in byId, false, "Stored weapon in Hold must NOT be auto-mounted");

  // Enemy ship with 4 broadside weapons already mounted and 2 unassigned lances → only prow & dorsal assigned, actorLink untouched.
  const enemy = {
    id: "v7qj7eAjSO6sUrAu",
    name: "Глас Откровения",
    type: "ship",
    ownership: { default: 0 },
    prototypeToken: { actorLink: false },
    system: { shipRelation: "enemy", shipType: "battlecruiser" },
    items: [
      { id: "hull", name: "Кардинал", type: "component", system: { kind: "hull", hull: { weaponCapacity: "Н1, НП1, ПБ2, ЛБ2" } } },
      { id: "p1", name: "Марс (ЛБ)", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } },
      { id: "p2", name: "Хеллус (ЛБ)", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "port" } } },
      { id: "s1", name: "Марс (ПБ)", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "star" } } },
      { id: "s2", name: "Хеллус (ПБ)", type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "star" } } },
      { id: "l1", name: "Проклятый огонь", type: "component", system: { kind: "weapon", weapon: { wType: "lance", arc: "" } } },
      { id: "l2", name: "Кузница Титана", type: "component", system: { kind: "weapon", weapon: { wType: "lance", arc: "" } } }
    ]
  };
  const enemyPlan = planShipAutoRepair(enemy, [{ sceneId: "sc1", id: "te1", actorId: enemy.id, actorLink: false }]);
  assert.equal(enemyPlan.linkPrototype, false, "Enemy ship prototype stays unlinked");
  assert.equal(enemyPlan.tokenLinks.length, 0, "Enemy ship tokens stay unlinked");
  assert.deepEqual(enemyPlan.weaponUpdates.map(u => u.arc).sort(), ["dorsal", "prow"]);
});
