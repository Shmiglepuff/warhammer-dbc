// tests/mods-and-equipment-v059.test.mjs
// Регрессионные тесты v0.5.9: заполнение всех модификаций оружия, брони, систем силовой брони,
// боеприпасов, оснащения техники, имплантов, химии, снаряжения, инструментов и корабельных узлов.

import test from "node:test";
import assert from "node:assert/strict";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { WEAPON_MODS_LIBRARY } from "../module/constants/weapon-mods-library.mjs";
import { ARMOR_MODS_LIBRARY } from "../module/constants/armor-mods-library.mjs";
import { POWER_ARMOUR_SYSTEMS } from "../module/constants/power-armour-systems.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import { VEHICLE_EQUIPMENT } from "../module/constants/vehicle-equipment.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { CHEMISTRY_LIBRARY } from "../module/constants/chemistry-library.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import { NL_ARMOR_MODS, NL_SHIP_COMPONENTS } from "../module/nightlords/library.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";

import { getModEffects, effectiveClip, effectiveRoF, mergeWeaponPropEntries } from "../module/combat/weapon-mods.mjs";
import { applyDamageFormulaDiceMods } from "../module/combat/attack/damage-roll.mjs";
import { shieldEffectiveAP, shieldBlastBonusByLocation } from "../module/combat/hand-shield.mjs";
import { getArmorModEffects, collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { prepareVehicleData } from "../module/data/derived/vehicle.mjs";
import { planActorSync, buildCanonicalCatalog } from "../module/seed/world-sync.mjs";

function byName(lib, name) {
  const hit = lib.find(x => x.name === name);
  assert.ok(hit, `Expected item "${name}" in library`);
  return hit;
}

function makeMockActor(items = [], overrides = {}) {
  const chars = {};
  for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]) {
    chars[k] = { base: 40, advance: 0, supernatural: 0, improvement: "none", grantedImp: "none", total: 40, bonus: 4 };
  }
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  sys.characteristics = chars;
  Object.assign(sys, overrides);
  const normItems = items.map((it, idx) => ({
    id: it.id || `it_${idx}`,
    _id: it.id || `it_${idx}`,
    name: it.name,
    type: it.type,
    img: it.img || "",
    system: structuredClone(it.system || {}),
    getFlag: (ns, key) => (ns === "warhammer-dbc" && key === "installed" ? it._installed : undefined)
  }));
  const map = new Map(normItems.map(i => [i.id, i]));
  const col = Object.assign(normItems, {
    contents: normItems,
    get: id => map.get(id)
  });
  return {
    id: "act_v059",
    name: "Test Acolyte",
    type: "character",
    system: sys,
    items: col,
    effects: []
  };
}

test("v0.5.9 Weapon Mods & Ammo: all key entries populated, critical bugs fixed, engine applies mods", () => {
  // 1. Key weaponMod fixes & numbers
  const laserSight = byName(WEAPON_MODS_LIBRARY, "Лазерный Прицел");
  assert.equal(laserSight.system.effects.singleShotMod, 10);

  const triplex = byName(WEAPON_MODS_LIBRARY, "Паттерн: Триплекс");
  assert.equal(triplex.system.effects.rofSemiSet, 3);
  assert.equal(triplex.system.effects.rofSemiMod, 0);

  const noctic = byName(WEAPON_MODS_LIBRARY, "Noctic Shield / Ноктиковый Щит");
  assert.equal(noctic.system.category, "shield");
  assert.equal(noctic.system.effects.shieldApMod, 1);
  assert.ok(noctic.system.effects.removeProps.includes("primitive"));

  const lathes = byName(WEAPON_MODS_LIBRARY, "Латейская Сталь");
  assert.equal(lathes.system.effects.damageMod, 2);
  assert.equal(lathes.system.effects.penMod, 3);
  assert.ok(lathes.system.effects.removeProps.includes("primitive"));

  const brutalShield = byName(WEAPON_MODS_LIBRARY, "Брутальное Экранирование");
  assert.equal(brutalShield.system.effects.shieldApMod, 2);
  assert.equal(brutalShield.system.effects.weightPct, 100);

  // Critical Aeldari weaponMod parser bug fixes
  const subsonic = byName(WEAPON_MODS_LIBRARY, "Субзвуковой Проектор");
  assert.ok(subsonic.system.effects.removeProps.includes("resonant"));
  assert.ok(subsonic.system.effects.removeProps.includes("vibro"));
  assert.ok(!subsonic.system.effects.addProps.some(p => p.key === "resonant"));

  const selfSharp = byName(WEAPON_MODS_LIBRARY, "Самозатачивающиеся Зубья");
  assert.ok(!selfSharp.system.effects.addProps.some(p => p.key === "reinforced" || p.key === "powerField"));

  const blackField = byName(WEAPON_MODS_LIBRARY, "Черное Поле");
  assert.ok(!blackField.system.effects.removeProps.includes("powerField"));

  // 2. Key ammo fixes & numbers
  const flamerShell = byName(AMMO_LIBRARY, "Пламенник");
  assert.equal(flamerShell.system.damageSubtype, "Fl");
  assert.ok(flamerShell.system.properties.some(p => p.key === "spray"));
  assert.ok(flamerShell.system.removeProps.includes("scatter"));

  const frag = byName(AMMO_LIBRARY, "Фраг");
  assert.equal(frag.system.damageDiceMod, -1);
  assert.equal(frag.system.damageSubtype, "Fr");
  assert.ok(frag.system.removeProps.includes("accurate"));

  const hotshot = byName(AMMO_LIBRARY, "Хотшот Вливатель");
  assert.equal(hotshot.system.damageDiceMod, 1);
  assert.equal(hotshot.system.reliabilityMod, -2);
  assert.equal(hotshot.system.clipSet, 1);

  // All 6 Aeldari Fusion fuels must include "fusion"
  const fusionFuels = AMMO_LIBRARY.filter(a => (Array.isArray(a.folder) ? a.folder.join("/") : String(a.folder || "")).includes("Фузионное"));
  assert.ok(fusionFuels.length >= 6);
  for (const ff of fusionFuels) {
    assert.ok(ff.system.weaponTypes.includes("fusion"), `Fusion fuel "${ff.name}" missing "fusion" weaponType`);
  }

  // Critical Aeldari/Drukhari ammo fixes
  const wiseDragon = byName(AMMO_LIBRARY, "Мудрый Дракон");
  assert.ok(wiseDragon.system.removeProps.includes("eldarRazorSharp"));
  assert.ok(!wiseDragon.system.properties.some(p => p.key === "eldarRazorSharp"));
  assert.equal(wiseDragon.system.damageSubtype, "Fl");

  const causticPoison = byName(AMMO_LIBRARY, "Едкий Яд");
  assert.ok(causticPoison.system.removeProps.includes("toxic"));
  assert.ok(!causticPoison.system.properties.some(p => p.key === "toxic"));

  // 3. Engine runtime verification (effectiveClip, effectiveRoF, negative dice, dieSizeOverride, hand-shield)
  const weapon = {
    id: "w1",
    type: "weapon",
    name: "Лазган",
    system: {
      equipped: true, weaponClass: "basic", weaponType: "laser",
      magazineMax: 60, rof_single: 1, rof_semi: 3, rof_full: 0,
      weaponProps: [{ key: "reliable", rating: 0 }, { key: "scatter", rating: 0 }]
    }
  };
  const triplexInst = { id: "m1", type: "weaponMod", name: triplex.name, system: { ...structuredClone(triplex.system), installedOn: "w1" } };
  const actor = makeMockActor([weapon, triplexInst]);
  const fx = getModEffects(actor, actor.items.get("w1"));
  const rof = effectiveRoF(actor.items.get("w1"), fx, null);
  assert.equal(rof.semi, 3, "Triplex sets S/3/– instead of adding +3 to become 6");
  assert.equal(rof.full, 0);

  const clipHot = effectiveClip(actor.items.get("w1"), fx, hotshot.system);
  assert.equal(clipHot, 1, "Hotshot charge pack overrides clip to 1");

  const mergedProps = mergeWeaponPropEntries(actor.items.get("w1"), fx, flamerShell.system);
  assert.ok(mergedProps.some(p => p.key === "spray"));
  assert.ok(!mergedProps.some(p => p.key === "scatter"), "Ammo removeProps strips scatter");

  // Negative dmgDiceMod & dieSizeOverride
  assert.equal(applyDamageFormulaDiceMods("2d10+4", { bonusDice: -1 }), "1d10+4");
  assert.equal(applyDamageFormulaDiceMods("1d10+2", { bonusDice: -2 }), "1d10+2");
  assert.equal(applyDamageFormulaDiceMods("1d10+2", { dieSizeOverride: 5 }), "1d5+2");

  // Hand shield mods (Brutal Shielding +2 AP & Blast Shielding ×2 vs Blast)
  const shield = {
    id: "sh1", type: "weapon", name: "Щит",
    system: { equipped: true, weaponClass: "melee", shieldAP: 4, shieldZones: "Т+Р1" }
  };
  const modBrutal = { id: "ms1", type: "weaponMod", name: brutalShield.name, system: { ...structuredClone(brutalShield.system), installedOn: "sh1" } };
  const blastShieldMod = byName(WEAPON_MODS_LIBRARY, "Взрывное Экранирование");
  const modBlast = { id: "ms2", type: "weaponMod", name: blastShieldMod.name, system: { ...structuredClone(blastShieldMod.system), installedOn: "sh1" } };
  const shActor = makeMockActor([shield, modBrutal, modBlast]);
  assert.equal(shieldEffectiveAP(shActor, shActor.items.get("sh1")), 6);
  assert.equal(shieldEffectiveAP(shActor, shActor.items.get("sh1"), { isBlast: true }), 12);
  assert.equal(shieldBlastBonusByLocation(shActor).body, 6);

  // Zero unknown weapon property keys across all weaponMods & ammo
  for (const wm of WEAPON_MODS_LIBRARY) {
    for (const p of wm.system.effects?.addProps || []) {
      const k = typeof p === "string" ? p : p?.key;
      assert.ok(WEAPON_PROPERTIES[k], `Unknown addProps key "${k}" on weaponMod "${wm.name}"`);
    }
    for (const k of wm.system.effects?.removeProps || []) {
      assert.ok(WEAPON_PROPERTIES[k], `Unknown removeProps key "${k}" on weaponMod "${wm.name}"`);
    }
  }
  for (const am of AMMO_LIBRARY) {
    for (const p of am.system.properties || []) {
      const k = typeof p === "string" ? p : p?.key;
      assert.ok(WEAPON_PROPERTIES[k], `Unknown property key "${k}" on ammo "${am.name}"`);
    }
    for (const k of am.system.removeProps || []) {
      assert.ok(WEAPON_PROPERTIES[k], `Unknown removeProps key "${k}" on ammo "${am.name}"`);
    }
  }
});

test("v0.5.9 Armor Mods, Power Armour Systems & Derived Mechanics", () => {
  const vambraces = byName(POWER_ARMOUR_SYSTEMS, "Бугрящиеся Наручи");
  assert.equal(vambraces.system.effects.apArms, -2);
  assert.deepEqual(vambraces.system.effects.charValueBonuses, [{ stat: "s", value: 10 }]);

  const osmotic = byName(POWER_ARMOUR_SYSTEMS, "Осмотическая Система Жизнеобеспечения");
  assert.ok(osmotic.system.effects.addProps.includes("sealed"));
  assert.ok(osmotic.system.effects.addProps.includes("void"));

  const gorget = byName(POWER_ARMOUR_SYSTEMS, "Горжет");
  assert.ok(gorget.system.effects.addProps.includes("gorget"));
  assert.equal(gorget.system.effects.propRatings?.gorget, 8);

  const reflective = byName(ARMOR_MODS_LIBRARY, "Отражающая");
  assert.equal(reflective.system.effects.apVsEnergy, 0);
  assert.equal(reflective.system.effects.apVsLs, 3);
  assert.ok(reflective.system.effects.skillBonuses.some(b => b.skill === "stealth" && b.value === -15));

  const ceramite = byName(ARMOR_MODS_LIBRARY, "Керамит");
  assert.equal(ceramite.system.effects.apVsFl, 3);
  assert.equal(ceramite.system.effects.immuneMelta, true);
  assert.equal(ceramite.system.effects.immuneDeflagrate, true);

  const exo = byName(ARMOR_MODS_LIBRARY, "Экзоскелет");
  assert.equal(exo.system.effects.carrySBonus, 2);

  // Derived engine check on Power Armour with Vambraces + Osmotic + Exoskeleton + Reflective + Ceramite
  const pa = {
    id: "pa1", type: "armor", name: "Силовая броня",
    system: {
      equipped: true, armorType: "power", head: 8, body: 8, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8,
      maxAgility: 40, strengthBonus: 20, weight: 80, properties: []
    }
  };
  const mVam = { id: "am1", type: "armorMod", name: vambraces.name, system: { ...structuredClone(vambraces.system), installedOn: "pa1" } };
  const mOsm = { id: "am2", type: "armorMod", name: osmotic.name, system: { ...structuredClone(osmotic.system), installedOn: "pa1" } };
  const mExo = { id: "am3", type: "armorMod", name: exo.name, system: { ...structuredClone(exo.system), installedOn: "pa1" } };
  const mRef = { id: "am4", type: "armorMod", name: reflective.name, system: { ...structuredClone(reflective.system), installedOn: "pa1" } };
  const mCer = { id: "am5", type: "armorMod", name: ceramite.name, system: { ...structuredClone(ceramite.system), installedOn: "pa1" } };

  const actor = makeMockActor([pa, mVam, mOsm, mExo, mRef, mCer]);
  prepareCharacterData(actor);

  // S: base 40 + PA 20 + Vambraces 10 = 70 (NOT +100!)
  assert.equal(actor.system.characteristics.s.total, 70);
  // Armor properties merged from Osmotic
  assert.ok(actor.system.absorption.armorProps?.includes("sealed"));
  assert.ok(actor.system.absorption.armorProps?.includes("void"));
  // Subtype AP & immunities propagated
  assert.equal(actor.system.absorption.vsSub.Ls, 3);
  assert.equal(actor.system.absorption.vsSub.Fl, 3);
  assert.equal(actor.system.absorption.immuneMelta, true);
  assert.equal(actor.system.absorption.immuneDeflagrate, true);
  // Skill bonus from Reflective (-15 Stealth unconditional)
  const stealthRes = collectItemSkillBonuses(actor, { skillKey: "stealth" });
  assert.equal(stealthRes.flatBonus, -15);
  // PowerSystem rejected on non-power armor
  const flak = { id: "fl1", type: "armor", name: "Флак", system: { equipped: true, armorType: "simple", body: 4, leftArm: 4, rightArm: 4 } };
  const badVam = { id: "am_bad", type: "armorMod", name: vambraces.name, system: { ...structuredClone(vambraces.system), installedOn: "fl1" } };
  const nonPaActor = makeMockActor([flak, badVam]);
  prepareCharacterData(nonPaActor);
  assert.equal(nonPaActor.system.characteristics.s.total, 40, "powerSystem must NOT grant S bonus on non-power armor");
  assert.equal(getArmorModEffects(nonPaActor, nonPaActor.items.get("fl1")).apArms, 0);

  // Night Lords armor mods structured
  assert.ok(NL_ARMOR_MODS.find(m => m.name.includes("Нострамо"))?.system.effects.skillBonuses.some(b => b.skill === "stealth" && b.value === 10));
});

test("v0.5.9 Implants (no double-count + Joint Reconfiguration), Drugs, Gear, Tools, Vehicles & Ships", () => {
  // 1. Joint Reconfiguration fix (+10 Ag total, NOT +10 Unnatural Ag.b! Canon Comm.Q: +10 A, -10 S, -5 T)
  const jointRec = IMPLANT_LIBRARY.find(i => /Joint Reconfiguration|Реконфигурация Суставов/i.test(i.name));
  assert.ok(jointRec);
  assert.equal(jointRec.system.effects.charBonusValue, 0);
  assert.deepEqual(jointRec.system.effects.charValueBonuses, [
    { stat: "ag", value: 10 },
    { stat: "s", value: -10 },
    { stat: "t", value: -5 }
  ]);

  // 2. Implant double-counting & quality check (Cortical Implant = +2 Unn Int on Good.Q, 0 on Comm.Q; NOT +4!)
  const cortical = IMPLANT_LIBRARY.find(i => /Cortical Implant|Кортикальный Имплант/i.test(i.name));
  assert.ok(cortical);
  const impActor = makeMockActor([
    { id: "imp1", type: "implant", name: cortical.name, system: { ...structuredClone(cortical.system), quality: "good" }, _installed: true },
    { id: "imp2", type: "implant", name: jointRec.name, system: structuredClone(jointRec.system), _installed: true }
  ]);
  prepareCharacterData(impActor);
  assert.equal(impActor.system.characteristics.int.bonus, 6, "Cortical Implant (Good.Q) gives +2 Unn Int (4+2=6), not +4");
  assert.equal(impActor.system.characteristics.ag.total, 50, "Joint Reconfiguration gives +10 Ag total (40+10=50)");
  assert.equal(impActor.system.characteristics.ag.bonus, 5, "Joint Reconfiguration does NOT give +10 Unnatural Ag.b");

  // 3. Drukhari chemistry & core after-effects
  const serpentin = CHEMISTRY_LIBRARY.find(c => /Серпентин|Serpentin/i.test(c.name));
  assert.ok(serpentin);
  assert.equal(serpentin.system.statMods.ws, 10);
  assert.equal(serpentin.system.statMods.ag, 10);

  const rose = CHEMISTRY_LIBRARY.find(c => /Rose|Роза/i.test(c.name));
  assert.ok(rose);
  assert.equal(rose.system.afterEffectStatMods.per, -40);

  // 4. Gear & Tools effects + bonuses
  const jumpPack = GEAR_LIBRARY.find(g => /Jump Pack|Прыжковый Ранец/i.test(g.name));
  assert.ok(jumpPack);
  assert.equal(jumpPack.system.effects.flyer, 12);

  const auspex = TOOLS_LIBRARY.find(t => /Auspex|Ауспекс/i.test(t.name));
  assert.ok(auspex);
  assert.ok(auspex.system.bonuses.some(b => b.skill === "awareness" && b.value === 20));

  const gearActor = makeMockActor([
    { id: "g1", type: "gear", name: jumpPack.name, system: structuredClone(jumpPack.system) },
    { id: "t1", type: "tool", name: auspex.name, system: structuredClone(auspex.system) }
  ]);
  prepareCharacterData(gearActor);
  assert.ok(gearActor.system.itemFlyerRating >= 12 || gearActor.system.movement?.flyer >= 12);
  const awRes = collectItemSkillBonuses(gearActor, { skillKey: "awareness" });
  assert.ok(awRes.condMods.some(c => c.mod === 20) || awRes.flatBonus >= 20);

  // 5. Vehicle equipment derived effects (sizeMod, structureMod, autonomousStat, Multi-Legged, Flickerfield)
  const spirits = VEHICLE_EQUIPMENT.find(v => v.name === "Духи Предков");
  const barge = VEHICLE_EQUIPMENT.find(v => v.name === "Баржа Мучительного Наслаждения");
  const flicker = VEHICLE_EQUIPMENT.find(v => v.name === "Мерцающее Поле Друкхари");
  assert.equal(spirits?.system.effects.autonomousStat, 60);
  assert.equal(barge?.system.effects.sizeMod, 2);
  assert.equal(barge?.system.effects.structureMod, 30);
  assert.equal(flicker?.system.effects.flickerfield, true);

  const vehSys = structuredClone(SYSTEM_DEFAULTS.Actor.vehicle);
  vehSys.size = 3;
  vehSys.armour = { front: 24, side: 24, rear: 20 };
  vehSys.structure = { value: 30, max: 30, critical: 0 };
  const vItems = [
    { id: "vg1", type: "vehicleGear", name: spirits.name, system: { ...structuredClone(spirits.system), active: true } },
    { id: "vg2", type: "vehicleGear", name: barge.name, system: { ...structuredClone(barge.system), active: true } }
  ];
  const vehicleActor = { id: "v1", name: "Raider", type: "vehicle", system: vehSys, items: Object.assign(vItems, { contents: vItems }) };
  prepareVehicleData(vehicleActor);
  assert.equal(vehicleActor.system.derived.structureMax, 60);
  assert.equal(vehicleActor.system.derived.sizeTotal, 5);
  assert.equal(vehicleActor.system.derived.armour.front, 35);
  assert.equal(vehicleActor.system.derived.autonomousOperate, 60);

  // 6. Ship components external flag + Night Lords warpLuring
  const extMismatch = SHIP_COMPONENTS.filter(c =>
    (c.system.shipProps || []).some(p => p.key === "external") && !c.system.external
  );
  assert.equal(extMismatch.length, 0, "All external ship components must have system.external = true");

  const visionVessel = NL_SHIP_COMPONENTS.find(c => /Сосуд видений/i.test(c.name));
  assert.ok(visionVessel?.system.shipProps.some(p => p.key === "warpLuring" && p.rating === 20));

  // 7. World-sync cleans up stale Joint Reconfiguration effects on existing actors
  const staleActor = makeMockActor([
    {
      id: "stale_jr",
      type: "implant",
      name: jointRec.name,
      system: {
        ...structuredClone(jointRec.system),
        effects: { ...structuredClone(SYSTEM_DEFAULTS.Item.implant.effects), charBonusStat: "ag", charBonusValue: 10, charValueBonuses: [] }
      }
    }
  ]);
  const plan = planActorSync(staleActor, buildCanonicalCatalog({ implants: [jointRec] }));
  assert.ok(plan.itemUpdates.length >= 1, "world-sync detects stale Joint Reconfiguration effects");
  const patchedFx = plan.itemUpdates[0]["system.effects"];
  assert.equal(patchedFx.charBonusValue, 0);
  assert.deepEqual(patchedFx.charValueBonuses, [
    { stat: "ag", value: 10 },
    { stat: "s", value: -10 },
    { stat: "t", value: -5 }
  ]);
});
