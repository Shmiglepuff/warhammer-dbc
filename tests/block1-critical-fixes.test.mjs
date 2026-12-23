import test from "node:test";
import assert from "node:assert/strict";

import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { getArmorModEffects, armorAcceptsPowerSystems } from "../module/combat/armor-mods.mjs";
import { resolveShipTurnStart, computeShipArcAndRange } from "../module/combat/void-combat.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import { SHIPTYPE_CATEGORY, resolveHullShipType, shipHullCategory } from "../module/constants/ship-tokens.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { POWER_ARMOUR_SYSTEMS } from "../module/constants/power-armour-systems.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { AELDARI_ARMOR } from "../module/constants/aeldari-armor.mjs";

function makeCharActor(items = []) {
  const actor = {
    type: "character",
    name: "Test Char",
    items,
    flags: {},
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    system: {
      race: "human",
      characteristics: {
        ws:  { base: 40, advances: 0, mod: 0 },
        bs:  { base: 40, advances: 0, mod: 0 },
        s:   { base: 40, advances: 0, mod: 0 },
        t:   { base: 40, advances: 0, mod: 0 },
        ag:  { base: 40, advances: 0, mod: 0 },
        int: { base: 40, advances: 0, mod: 0 },
        per: { base: 40, advances: 0, mod: 0 },
        wp:  { base: 40, advances: 0, mod: 0 },
        fel: { base: 40, advances: 0, mod: 0 },
        inf: { base: 30, advances: 0, mod: 0 }
      },
      wounds: { value: 15, max: 15 },
      encumbrance: { current: 0, max: 0 },
      movement: { halfMove: 0, move: 0, charge: 0, run: 0 },
      conditions: {},
      size: 0
    }
  };
  actor.items.get = id => actor.items.find(i => i.id === id);
  return actor;
}

test("Block 1: armor-mods exposes charValueBonuses, speedMod, specials & accepts terminator/exosuit/Agaith", () => {
  const gravMeshDef = ARMOR_MODS_LIBRARY.find(m => m.name === "Гравитационная Сетка Подвеса");
  const magBootsDef = POWER_ARMOUR_SYSTEMS.find(m => m.name === "Магнетические Подошвы");
  const vambracesDef = POWER_ARMOUR_SYSTEMS.find(m => m.name === "Бугрящиеся Наручи");
  assert.ok(gravMeshDef && magBootsDef && vambracesDef);

  const termArmor = {
    id: "term1", type: "armor", name: "Терминаторский доспех",
    system: { equipped: true, armorType: "terminator", head: 14, body: 14, leftArm: 14, rightArm: 14, leftLeg: 14, rightLeg: 14, weight: 100, properties: [] }
  };
  const agaith = {
    id: "ag1", type: "armor", name: "Ложное Лицо (Agaith)",
    system: { equipped: true, armorType: "mesh", head: 3, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0, weight: 1, properties: [] }
  };
  const plainMesh = {
    id: "m1", type: "armor", name: "Ячеистая Броня",
    system: { equipped: true, armorType: "mesh", head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, weight: 4, properties: [] }
  };

  assert.equal(armorAcceptsPowerSystems(termArmor), true);
  assert.equal(armorAcceptsPowerSystems(agaith), true);
  assert.equal(armorAcceptsPowerSystems(plainMesh), false);

  const mGrav = { id: "am1", type: "armorMod", name: gravMeshDef.name, system: { ...structuredClone(gravMeshDef.system), installedOn: "term1" } };
  const mMag  = { id: "am2", type: "armorMod", name: magBootsDef.name, system: { ...structuredClone(magBootsDef.system), installedOn: "term1", active: true } };
  const mVam  = { id: "am3", type: "armorMod", name: vambracesDef.name, system: { ...structuredClone(vambracesDef.system), installedOn: "term1" } };

  const actor = makeCharActor([termArmor, mGrav, mMag, mVam]);
  const fx = getArmorModEffects(actor, termArmor);
  assert.equal(fx.speedMod, 2);
  assert.ok(fx.charValueBonuses.some(b => b.stat === "ag" && b.value === -10));
  assert.ok(fx.charValueBonuses.some(b => b.stat === "s" && b.value === 10));
  assert.ok(fx.specials.some(s => s.source === "Гравитационная Сетка Подвеса"));

  // Prepare derived character data: verify no double-counting!
  prepareCharacterData(actor);
  // Base S 40 + Vambraces 10 = 50 (exactly once)
  assert.equal(actor.system.characteristics.s.total, 50);
  // Base Ag 40 - MagBoots 10 = 30 (exactly once)
  assert.equal(actor.system.characteristics.ag.total, 30);
  // Base SPD for Ag.b 3 (size 0) = 3, + GravMesh 2 = 5 (exactly once), and MagBoots blocks run
  assert.equal(actor.system.movement.halfMove, 5);
  assert.equal(actor.system.movement.run, 0);
});

test("Block 1: every ship hull has canonical hull.shipType and disambiguates Опустошение / Голиаф", () => {
  const hulls = SHIP_COMPONENTS.filter(c => c.system?.kind === "hull");
  assert.ok(hulls.length >= 100);
  for (const h of hulls) {
    const st = h.system?.hull?.shipType;
    assert.ok(st && SHIPTYPE_CATEGORY[st], `Hull "${h.name}" must have valid system.hull.shipType, got "${st}"`);
  }

  const devHulls = hulls.filter(h => h.name === "Опустошение");
  assert.equal(devHulls.length, 2);
  assert.deepEqual(devHulls.map(h => h.system.hull.shipType).sort(), ["cruiser", "raider"]);

  const golHulls = hulls.filter(h => h.name === "Голиаф");
  assert.equal(golHulls.length, 2);
  assert.deepEqual(golHulls.map(h => h.system.hull.shipType).sort(), ["battleship", "transport"]);

  const raiderDev = devHulls.find(h => h.system.hull.shipType === "raider");
  const cruiserDev = devHulls.find(h => h.system.hull.shipType === "cruiser");
  assert.equal(resolveHullShipType(raiderDev, "cruiser"), "raider");
  assert.equal(resolveHullShipType(cruiserDev, "raider"), "cruiser");
  assert.equal(shipHullCategory(raiderDev.name, "cruiser", raiderDev), "Рейдеры");
  assert.equal(shipHullCategory(cruiserDev.name, "raider", cruiserDev), "Крейсеры");
});

test("Block 1: ship derived shipType drives weapon arc even when actor.system.shipType is stale", () => {
  const raiderHull = SHIP_COMPONENTS.find(c => c.name === "Опустошение" && c.system?.hull?.shipType === "raider");
  const prowMacro = {
    id: "w1", type: "component", name: "Носовые макроорудия",
    system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "prow", range: 6, strength: 3, damage: "1d10+2" } }
  };
  // Actor shipType stale as "cruiser", but hull is a Raider (escort: prow arc is ±45°, NOT ±135°).
  const shipActor = {
    id: "s1", type: "ship", name: "Рейдер",
    items: [
      { id: "h1", type: "component", name: raiderHull.name, system: structuredClone(raiderHull.system) },
      prowMacro
    ],
    system: {
      shipType: "cruiser",
      hullIntegrity: { value: 30 },
      crew: { population: 100, morale: 100 },
      spMax: 50
    }
  };
  prepareShipData(shipActor);
  assert.equal(shipActor.system.derived.shipType, "raider");

  // Target at +90° (starboard broadside): cruiser prow (±135°) would allow it, escort prow (±45°) forbids it!
  const geo = computeShipArcAndRange(
    shipActor,
    { center: { x: 0, y: 0 }, document: { rotation: 0 } },
    { center: { x: 300, y: 0 }, name: "Цель", actor: { type: "ship", system: { derived: { chars: { voidShields: 1, armour: 15 } } } } },
    { size: 100, distance: 1, units: "ПЕ" }
  );
  const wGeo = geo.evaluateWeapon(prowMacro);
  assert.equal(wGeo.arcOk, false, "Raider prow weapon must use ±45° escort arc, not stale cruiser ±135°");
});

test("Block 1: CM <= 10 halves SPD and adds a second MN penalty (Книга Пустоты, с. 125)", () => {
  const hull = SHIP_COMPONENTS.find(c => c.name === "Лунный" && c.system?.kind === "hull")
    || SHIP_COMPONENTS.find(c => c.system?.kind === "hull" && (c.system?.chars?.speed || 0) >= 5 && (c.system?.chars?.speed || 0) <= 8);
  assert.ok(hull);
  const shipActor = {
    id: "s2", type: "ship", name: "Крейсер",
    items: [{ id: "h1", type: "component", name: hull.name, system: structuredClone(hull.system) }],
    system: {
      shipType: hull.system.hull.shipType,
      hullIntegrity: { value: hull.system.hull.hullIntegrity },
      crew: { population: 100, morale: 10 },
      spMax: 100
    }
  };
  prepareShipData(shipActor);
  assert.equal(shipActor.system.derived.chars.speed, Math.floor(hull.system.chars.speed / 2));
  assert.equal(shipActor.system.derived.penalties.speedTest, 0);
  assert.equal(shipActor.system.derived.chars.manoeuvrability, hull.system.chars.manoeuvrability - 20);
  assert.equal(shipActor.system.derived.penalties.command, -30);
  assert.equal(shipActor.system.derived.chars.detection, hull.system.chars.detection - 10);
});

test("Block 1: resolveShipTurnStart restores innate shields and reports voidShieldsBase (not 0)", async () => {
  const posted = [];
  const origChat = globalThis.ChatMessage;
  const origGame = globalThis.game;
  globalThis.game = { settings: { get: () => "publicroll" }, user: { id: "u1" }, users: [] };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor.name }),
    applyRollMode: data => data,
    create: async payload => { posted.push(payload); }
  };
  try {
    // Case 1: Ship with voidShieldsBase=2 and NO separate kind="voidShield" node, shields currently down (chars.voidShields = 0).
    const shipActor = {
      id: "s3", type: "ship", name: "Тест-щит",
      items: [],
      system: {
        voidShieldsDown: true,
        derived: { chars: { voidShields: 0 }, voidShieldsBase: 2 }
      },
      async update(patch) {
        if ("system.voidShieldsDown" in patch) this.system.voidShieldsDown = patch["system.voidShieldsDown"];
      }
    };
    const res = await resolveShipTurnStart(shipActor, { postChat: true });
    assert.equal(res.recharged, true);
    assert.equal(shipActor.system.voidShieldsDown, false);
    assert.equal(posted.length, 1);
    assert.match(posted[0].content, /1 VS/, "В первый СХ после схлопывания возвращается половина VS (с. 121)");
  } finally {
    globalThis.ChatMessage = origChat;
    globalThis.game = origGame;
  }
});

test("Block 1: catalog descriptions are cleaned of PDF glue, truncations, and copy-paste typos", () => {
  const dirtyEndRx = /(?:Узел|Жилые отсеки|Мостик|Датчики|Плазменное|Энергетическое|Ракетные батареи|Экзотическое|Улучшение|●\u200b?|,)$/;
  for (const c of SHIP_COMPONENTS) {
    const d = String(c.system?.description || "").trim();
    assert.equal(dirtyEndRx.test(d), false, `Dirty trailing glue on ship component "${c.name}": ...${d.slice(-60)}`);
    assert.equal(/^(?:двигателей|стриксис)\s+/i.test(d), false, `Leading junk word on "${c.name}"`);
  }
  const destab = SHIP_COMPONENTS.find(c => c.name === "Дестабилизирующие макробатареи");
  assert.ok(destab, "Renamed Дестабилизирующие -> Дестабилизирующие макробатареи");
  assert.match(destab.system.description, /не наносит урона Прочности корпуса\.$/);

  const frontal = SHIP_COMPONENTS.find(c => c.name === "Фронтальный щит");
  assert.ok(frontal);
  assert.ok(frontal.system.description.endsWith("."));

  const clawArmor = AELDARI_ARMOR.find(a => a.name === "Броня Ослепляющего Когтя");
  assert.ok(clawArmor);
  assert.equal(/кристального дракона/i.test(clawArmor.system.description), false);
  assert.match(clawArmor.system.description, /броня ослепляющего когтя/i);

  const fortuneArmor = AELDARI_ARMOR.find(a => a.name === "Броня Фортуны");
  assert.ok(fortuneArmor && fortuneArmor.system.description.endsWith("."));

  const gravTether = WEAPON_MODS_LIBRARY.find(m => m.name === "Гравитационный Трос");
  assert.ok(gravTether && gravTether.system.description.endsWith("."));
});
