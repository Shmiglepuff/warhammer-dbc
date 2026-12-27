import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NECRO_IMPLANTS,
  NECRO_IMPLANT_SPECS,
  NECRO_REACTIVE_ACTIONS,
  matchNecroImplantSpec,
  resolveNecroReactionSpec,
  evaluateNecroReaction,
  listActorNecroReactions
} from "../module/constants/necro-implants.mjs";
import {
  SCOURGE_NATURAL_WEAPONS,
  SCOURGE_NATURAL_WEAPONS_BY_KEY,
  matchScourgeBioimplantWeapon,
  buildScourgeNaturalWeaponData
} from "../module/constants/scourge-natural-weapons.mjs";
import { DRUKHARI_BIOIMPLANTS } from "../module/constants/drukhari-bio.mjs";
import { AMMO_LIBRARY } from "../module/constants/ammo-library.mjs";
import {
  AMMO_CATEGORIES,
  AMMO_STRUCTURED_FIELD_KEYS,
  extractAmmoMechanics,
  hasStructuredAmmoMechanics,
  formatAmmoMechanicTags
} from "../module/constants/ammo.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";
import { isNaturalOrUnarmedWeapon } from "../module/constants/combat-traits-mechanics.mjs";
import { buildAttackProfile } from "../module/combat/attack/profile.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor(items = [], charOverrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(sys.characteristics || {})) {
    sys.characteristics[ck].base = 40;
    sys.characteristics[ck].advance = 0;
  }
  for (const [ck, patch] of Object.entries(charOverrides)) {
    sys.characteristics[ck] = { ...(sys.characteristics[ck] || {}), ...patch };
  }
  const normItems = items.map((it, idx) => {
    const o = structuredClone(it);
    o.id ??= `it-${idx + 1}`;
    o._id ??= o.id;
    o.flags ??= {};
    o.getFlag = (ns, k) => o.flags?.[ns]?.[k];
    return o;
  });
  const col = Object.assign([...normItems], {
    contents: normItems,
    get: (id) => normItems.find(x => x.id === id || x._id === id) || null,
    filter: (fn) => normItems.filter(fn),
    some: (fn) => normItems.some(fn),
    find: (fn) => normItems.find(fn),
    map: (fn) => normItems.map(fn)
  });
  const actor = {
    id: "act-w6c",
    uuid: "Actor.act-w6c",
    name: "Тест Wave 6C",
    type: "character",
    system: sys,
    items: col,
    effects: [],
    flags: {},
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; }
  };
  prepareCharacterData(actor);
  return actor;
}

// ============================================================================
// 1. NECRODERMIS IMPLANTS (16/16 ENRICHED) + REACTIVE 1⚙ ACTIONS
// ============================================================================
test("Necrodermis Implants: all 68 Liber Aeternum augments exist, preserve FX0 schema, and all 16 Tier I nodes carry structured specs", () => {
  assert.equal(NECRO_IMPLANTS.length, 68, "Expected 68 Necrodermis augments (Liber Aeternum Ch. VI)");
  assert.equal(NECRO_IMPLANT_SPECS.length, 16, "Expected 16 structured Tier I Necrodermis implant specs");

  const expectedUnderAutomated = [
    "phase_residue_spectrometer",
    "reactive_necrodermis_mesh",
    "vector_inversion_drive",
    "gauss_dissipation_node",
    "tesseract_cache",
    "canoptek_scout_cradle",
    "canoptek_microforge",
    "tesseract_anchor",
    "gravitic_singularity_matrix",
    "tomb_network_interdictor"
  ];

  const matchedKeys = new Set();
  for (const imp of NECRO_IMPLANTS) {
    assert.equal(imp.type, "implant");
    assert.equal(imp.system.category, "necrodermal");
    assert.equal(imp.system.book, "necrons");
    const fx = imp.system.effects;
    assert.ok(Array.isArray(fx.charBonuses), `${imp.name} must keep charBonuses array`);
    assert.ok(Array.isArray(fx.charValueBonuses), `${imp.name} must keep charValueBonuses array`);
    assert.equal(typeof fx.tbAbsorption, "number", `${imp.name} must keep tbAbsorption number`);
    assert.equal(typeof fx.apAll, "number", `${imp.name} must keep apAll number`);

    const spec = matchNecroImplantSpec(imp);
    if (imp.folder === "Гробничные узлы (Тир I)") {
      assert.ok(spec, `Expected structured spec match for Tier I ${imp.name}`);
      matchedKeys.add(spec.key);
      const hasStructured = Boolean(
        fx.testMods?.length || fx.reactiveActionKey || fx.passiveSpec || fx.actionSpec || fx.storageSpec || fx.reactiveSpec
      );
      assert.ok(hasStructured, `${imp.name} must expose structured mechanical data in system.effects`);
    }
  }

  for (const k of expectedUnderAutomated) {
    assert.ok(matchedKeys.has(k), `Under-automated Necrodermis implant ${k} must be covered`);
  }

  // Verify specific structured fields on enriched implants
  const cache = NECRO_IMPLANTS.find(i => /Tesseract Cache/i.test(i.name));
  assert.equal(cache.system.effects.storageSpec.maxWeightKgByQuality.best, 20);
  const anchor = NECRO_IMPLANTS.find(i => /Tesseract Anchor/i.test(i.name));
  assert.equal(anchor.system.effects.actionSpec.cogCost, 2);
  assert.equal(anchor.system.effects.actionSpec.radiusByQuality.best, 5);
  const scout = NECRO_IMPLANTS.find(i => /Canoptek Scout Cradle/i.test(i.name));
  assert.equal(scout.system.effects.actionSpec.linkRangeByQuality.best, 300);
  const microforge = NECRO_IMPLANTS.find(i => /Canoptek Microforge/i.test(i.name));
  assert.equal(microforge.system.effects.actionSpec.maxRarity, 2);
  const grav = NECRO_IMPLANTS.find(i => /Gravitic Singularity Matrix/i.test(i.name));
  assert.equal(grav.system.effects.actionSpec.terrainPenalty, -30);
  const interdictor = NECRO_IMPLANTS.find(i => /Tomb Network Interdictor/i.test(i.name));
  assert.equal(interdictor.system.effects.actionSpec.radiusByQuality.best, 15);
});

test("Necrodermis Reactive 1⚙ Actions: specs, evaluators, quality scaling, and AE payloads", () => {
  assert.ok(NECRO_REACTIVE_ACTIONS.reactive_necrodermis_mesh);
  assert.ok(NECRO_REACTIVE_ACTIONS.gauss_dissipation_node);
  assert.ok(NECRO_REACTIVE_ACTIONS.vector_inversion_drive);
  assert.ok(NECRO_REACTIVE_ACTIONS.noospheric_firewall_sever);

  // Lookup by key, EN name, and RU name
  assert.equal(resolveNecroReactionSpec("reactive_necrodermis_mesh")?.key, "reactive_necrodermis_mesh");
  assert.equal(resolveNecroReactionSpec("Реактивная Сетка")?.key, "reactive_necrodermis_mesh");
  assert.equal(resolveNecroReactionSpec("Узел Гауссовой Диссипации")?.key, "gauss_dissipation_node");
  assert.equal(resolveNecroReactionSpec("Привод Инверсии Вектора")?.key, "vector_inversion_drive");
  assert.equal(resolveNecroReactionSpec("Ноосферный Файрвол")?.key, "noospheric_firewall_sever");
  assert.equal(resolveNecroReactionSpec("Несуществующий Имплант"), null);

  // 1. Reactive Necrodermis Mesh (+1 / +2 / +3 AP by quality, cap +3)
  const meshPoor = evaluateNecroReaction("reactive_necrodermis_mesh", { quality: "poor", location: "body" });
  const meshGood = evaluateNecroReaction("reactive_necrodermis_mesh", { quality: "good", location: "head" });
  const meshBest = evaluateNecroReaction("reactive_necrodermis_mesh", { quality: "best" });
  assert.equal(meshPoor.cogCost, 1);
  assert.equal(meshPoor.apBonus, 1);
  assert.equal(meshPoor.aeData.changes[0].key, "wda.armor.body");
  assert.equal(meshPoor.aeData.changes[0].value, "1");
  assert.equal(meshGood.apBonus, 2);
  assert.equal(meshGood.aeData.changes[0].key, "wda.armor.head");
  assert.equal(meshBest.apBonus, 3);
  assert.equal(meshBest.tempApCap, 3);
  assert.equal(meshBest.aeData.changes[0].key, "wda.armor.all");

  // 2. Gauss Dissipation Node (1d5 / 1d5+2 / 1d5+4 vs Energy, not Warp/Psy)
  const gaussPoor = evaluateNecroReaction("gauss_dissipation_node", { quality: "poor", damageType: "energy", rollValue: 4 });
  const gaussBest = evaluateNecroReaction("gauss_dissipation_node", { quality: "best", damageType: "energy", rollValue: 3 });
  const gaussWarp = evaluateNecroReaction("gauss_dissipation_node", { quality: "best", damageType: "energy", isWarp: true, rollValue: 5 });
  const gaussImp  = evaluateNecroReaction("gauss_dissipation_node", { quality: "good", damageType: "impact", rollValue: 5 });
  assert.equal(gaussPoor.eligible, true);
  assert.equal(gaussPoor.reductionFormula, "1d5");
  assert.equal(gaussPoor.reducedDamage, 4);
  assert.equal(gaussBest.reductionFormula, "1d5+4");
  assert.equal(gaussBest.reducedDamage, 7);
  assert.equal(gaussWarp.eligible, false);
  assert.equal(gaussWarp.reducedDamage, 0);
  assert.equal(gaussImp.eligible, false);

  // 3. Vector Inversion Drive (A.b × 1 / 2 / 3 fall height reduction; 0 => lands on feet)
  const actor = makeActor([], { ag: { base: 50 } }); // A.b = 5
  const vecPoor = evaluateNecroReaction("vector_inversion_drive", { actor, quality: "poor", fallHeightMeters: 12 });
  const vecGood = evaluateNecroReaction("vector_inversion_drive", { actor, quality: "good", fallHeightMeters: 12 });
  const vecBest = evaluateNecroReaction("vector_inversion_drive", { actor, quality: "best", fallHeightMeters: 12 });
  assert.equal(vecPoor.reducedMeters, 5);
  assert.equal(vecPoor.effectiveFallHeight, 7);
  assert.equal(vecPoor.landsOnFeet, false);
  assert.equal(vecGood.reducedMeters, 10);
  assert.equal(vecGood.effectiveFallHeight, 2);
  assert.equal(vecBest.reducedMeters, 15);
  assert.equal(vecBest.effectiveFallHeight, 0);
  assert.equal(vecBest.landsOnFeet, true);
});

test("listActorNecroReactions: returns only installed Necrodermis reactive implants with full UI & AE payload", () => {
  const mesh = structuredClone(NECRO_IMPLANTS.find(i => /Reactive Necrodermis Mesh/i.test(i.name)));
  mesh.id = "imp-mesh";
  mesh.system.quality = "best";
  mesh.flags = { "warhammer-dbc": { installed: true } };

  const gauss = structuredClone(NECRO_IMPLANTS.find(i => /Gauss Dissipation Node/i.test(i.name)));
  gauss.id = "imp-gauss";
  gauss.system.quality = "good";
  gauss.flags = { "warhammer-dbc": { installed: true } };

  const vectorUninstalled = structuredClone(NECRO_IMPLANTS.find(i => /Vector Inversion Drive/i.test(i.name)));
  vectorUninstalled.id = "imp-vec";
  vectorUninstalled.flags = { "warhammer-dbc": { installed: false } };

  const actor = makeActor([mesh, gauss, vectorUninstalled], { ag: { base: 40 } });
  const activeList = listActorNecroReactions(actor);
  assert.equal(activeList.length, 2, "Only installed reactive implants should be listed by default");
  assert.deepEqual(activeList.map(r => r.key), ["reactive_necrodermis_mesh", "gauss_dissipation_node"]);

  for (const r of activeList) {
    assert.ok(r.itemId);
    assert.equal(r.cogCost, 1);
    assert.ok(r.label.includes("1⚙"));
    assert.ok(r.summary.length > 10);
    assert.ok(r.aeData && typeof r.aeData === "object");
    assert.ok(r.effectSpec && typeof r.effectSpec === "object");
  }

  const allList = listActorNecroReactions(actor, { includeUninstalled: true });
  assert.equal(allList.length, 3, "includeUninstalled: true should include uninstalled vector drive");
});

// ============================================================================
// 2. 5 SCOURGE BIOIMPLANT NATURAL WEAPONS
// ============================================================================
test("Scourge Natural Weapons: exactly 5 canonical combat bioimplants match DRUKHARI_BIOIMPLANTS", () => {
  assert.equal(SCOURGE_NATURAL_WEAPONS.length, 5, "Must define exactly 5 Scourge bioimplant natural weapons");

  const matched = DRUKHARI_BIOIMPLANTS.filter(b => matchScourgeBioimplantWeapon(b));
  assert.equal(matched.length, 5, `Expected 5 matches in DRUKHARI_BIOIMPLANTS, got ${matched.length}`);
  assert.deepEqual(
    matched.map(m => matchScourgeBioimplantWeapon(m).key).sort(),
    ["beak", "beak_clamp", "crows_beak", "dragons_wings", "hawks_beak"]
  );

  // Must NOT match Beak Sprayer (ranged flamer), Monoclaws, Grasping Talons, plain Wings, or weapon items
  assert.equal(matchScourgeBioimplantWeapon("Beak Sprayer / Клюв-Разбрызгиватель"), null);
  assert.equal(matchScourgeBioimplantWeapon("Monoclaws / Монокогти"), null);
  assert.equal(matchScourgeBioimplantWeapon("Grasping Talons / Хватающие Когти"), null);
  assert.equal(matchScourgeBioimplantWeapon("Wings / Крылья"), null);
  assert.equal(matchScourgeBioimplantWeapon({ type: "weapon", name: "Beak / Клюв" }), null);

  // Verify exact canonical stats
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.dragons_wings.damage, "1d10+3");
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.dragons_wings.penetration, 3);
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.dragons_wings.deadly, true);
  assert.ok(!SCOURGE_NATURAL_WEAPONS_BY_KEY.dragons_wings.weaponProps.some(p => p.key === "primitive"));
  assert.ok(SCOURGE_NATURAL_WEAPONS_BY_KEY.dragons_wings.weaponProps.some(p => p.key === "reinforced"));

  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak.damage, "1d10+3");
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak.penetration, 3);
  assert.ok(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak.weaponProps.some(p => p.key === "primitive"));

  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.crows_beak.damage, "1d10+3");
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.crows_beak.penetration, 3);
  assert.ok(SCOURGE_NATURAL_WEAPONS_BY_KEY.crows_beak.weaponProps.some(p => p.key === "precise"));

  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.hawks_beak.damage, "1d10+3");
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.hawks_beak.penetration, 6, "Hawk's Beak must double Pen (3 -> 6)");

  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak_clamp.damage, "1d10+4");
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak_clamp.penetration, 4);
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak_clamp.grappleSpec.strength, 50);
  assert.equal(SCOURGE_NATURAL_WEAPONS_BY_KEY.beak_clamp.grappleSpec.unnaturalS, 4);
});

test("buildScourgeNaturalWeaponData: creates valid Foundry weapon item with flags and natural-weapon interop", () => {
  for (const spec of SCOURGE_NATURAL_WEAPONS) {
    const implantItem = {
      id: `imp-${spec.key}`,
      type: "implant",
      name: spec.implantName,
      system: { category: "bioimplant", quality: "good" }
    };
    const wData = buildScourgeNaturalWeaponData(implantItem);
    assert.ok(wData, `buildScourgeNaturalWeaponData failed for ${spec.key}`);
    assert.equal(wData.type, "weapon");
    assert.equal(wData.system.weaponClass, "melee");
    assert.equal(wData.system.weaponType, "natural");
    assert.equal(wData.system.natural, true);
    assert.equal(wData.system.damage, spec.damage);
    assert.equal(wData.system.damageType, "rending");
    assert.equal(wData.system.penetration, spec.penetration);
    assert.equal(wData.system.quality, "good");
    assert.equal(wData.flags["warhammer-dbc"].grantedByImplantId, `imp-${spec.key}`);
    assert.equal(wData.flags["warhammer-dbc"].scourgeNaturalWeapon, spec.key);

    for (const p of wData.system.weaponProps) {
      assert.ok(WEAPON_PROPERTIES[p.key], `Unknown weaponProp key "${p.key}" in ${spec.key}`);
    }

    assert.equal(isNaturalOrUnarmedWeapon(wData), true, `${spec.key} must be recognized as natural weapon`);
  }

  assert.equal(buildScourgeNaturalWeaponData(null), null);
  assert.equal(buildScourgeNaturalWeaponData({ id: "x", type: "implant", name: "Hollow Bones / Полые Кости" }), null);
});

// ============================================================================
// 3. ALL 26+ SPECIAL AMMO STRUCTURED MECHANICS + AMMO HELPERS
// ============================================================================
test("AMMO_LIBRARY: ZERO non-standard special ammo entries remain text-only", () => {
  assert.ok(AMMO_LIBRARY.length >= 230, `Expected >= 230 ammo entries, got ${AMMO_LIBRARY.length}`);
  assert.ok(AMMO_STRUCTURED_FIELD_KEYS.includes("ignoreShield"));
  assert.ok(AMMO_STRUCTURED_FIELD_KEYS.includes("ignoreIncorporeal"));
  assert.ok(AMMO_STRUCTURED_FIELD_KEYS.includes("clipInfinite"));
  assert.ok(AMMO_CATEGORIES.shuriken_crystals);

  const nonStandard = AMMO_LIBRARY.filter(a =>
    !(Array.isArray(a.folder) && a.folder[0] === "Стандартные" && a.folder.length === 1)
  );
  const textOnly = nonStandard.filter(a => !hasStructuredAmmoMechanics(a));
  assert.deepEqual(
    textOnly.map(a => a.name),
    [],
    `Found text-only special ammo entries: ${textOnly.map(a => a.name).join(", ")}`
  );

  // Every ammo property key must remain a valid WEAPON_PROPERTIES key
  for (const a of AMMO_LIBRARY) {
    for (const p of (a.system?.properties || [])) {
      assert.ok(WEAPON_PROPERTIES[p.key], `${a.name}: invalid weapon property "${p.key}"`);
    }
    for (const c of (a.system?.condMods || [])) {
      for (const p of (c.wp || [])) {
        const k = typeof p === "string" ? p : p?.key;
        assert.ok(WEAPON_PROPERTIES[k], `${a.name} condMod "${c.label}": invalid weapon property "${k}"`);
      }
    }
  }
});

test("AMMO_LIBRARY & ammo.mjs: canonical structured mechanics for key special ammo", () => {
  const byName = (name) => {
    const found = AMMO_LIBRARY.find(a => a.name === name);
    assert.ok(found, `Ammo not found: ${name}`);
    return found;
  };

  // Поющая Ячейка: clipInfinite = true
  const singer = byName("Поющая Ячейка");
  const singerM = extractAmmoMechanics(singer);
  assert.equal(singerM.clipInfinite, true);
  assert.ok(formatAmmoMechanicTags(singer).includes("∞ Магазин"));

  // Verify buildAttackProfile picks up clipInfinite from Поющая Ячейка
  const lasgun = {
    id: "w-las", name: "Лазган", type: "weapon",
    system: { weaponClass: "basic", weaponType: "laser", damage: "1d10+3", damageType: "energy", penetration: 0, magazineMax: 60, magazineCur: 60, loadedAmmoId: "ammo-singer", weaponProps: [] }
  };
  const singerCopy = structuredClone(singer);
  singerCopy.id = "ammo-singer";
  const actor = makeActor([lasgun, singerCopy]);
  const prof = buildAttackProfile(actor, actor.items.get("w-las"), "single", {});
  assert.equal(prof.clipInfinite, true, "buildAttackProfile must mark Поющая Ячейка as clipInfinite");

  // Мерцающий Сюрикен: ignoreShield + ignoreIncorporeal + ignoreCover
  const blink = byName("Мерцающий Сюрикен");
  const blinkM = extractAmmoMechanics(blink);
  assert.equal(blinkM.ignoreShield, true);
  assert.equal(blinkM.ignoreIncorporeal, true);
  assert.equal(blinkM.ignoreCover, true);
  assert.ok(blinkM.condMods.length >= 1);
  assert.ok(formatAmmoMechanicTags(blink).includes("Игнор щитов"));
  assert.ok(formatAmmoMechanicTags(blink).includes("Игнор Бесплотных"));

  // Кровопускатель (Пули + Сюрикен): bleeding onHitEffect + condMods
  for (const nm of ["Кровопускатель", "Кровопускатель (Сюрикен)"]) {
    const m = extractAmmoMechanics(byName(nm));
    assert.equal(m.onHitEffect?.kind, "bleeding");
    assert.equal(m.onHitEffect?.grantsCondition, "bleeding");
    assert.ok(m.condMods.length >= 1);
  }

  // Шататель & Дротик: knockdown onHitEffect + condMods
  for (const nm of ["Шататель", "Дротик"]) {
    const m = extractAmmoMechanics(byName(nm));
    assert.equal(m.onHitEffect?.kind, "knockdown");
    assert.equal(m.onHitEffect?.testChar, "s");
    assert.equal(m.onHitEffect?.testMod, 20);
    assert.equal(m.onHitEffect?.sizeMult, 15);
    assert.ok(m.condMods.length >= 1);
  }

  // Гроза Ведьм: anti-psyker witchbane condMods + onHitEffect
  const witchbane = extractAmmoMechanics(byName("Гроза Ведьм"));
  assert.equal(witchbane.onHitEffect?.kind, "witchbane");
  assert.equal(witchbane.onHitEffect?.currentPrMod, -1);
  assert.equal(witchbane.onHitEffect?.triggerWarpInstability, true);
  assert.ok(witchbane.condMods.length >= 1);

  // Ожог Души: ignoreDaemonic + sanctified anti-warp condMod + -30 mental/warp penalty
  const soulBurn = extractAmmoMechanics(byName("Ожог Души"));
  assert.equal(soulBurn.ignoreDaemonic, true);
  assert.equal(soulBurn.onHitEffect?.kind, "soul_burn");
  assert.equal(soulBurn.onHitEffect?.mentalAndWarpPenalty, -30);
  assert.ok(soulBurn.condMods.some(c => c.wp?.includes("sanctified")));

  // Деревенант: anti-heal 2 rounds + necron forced phase out
  const derevenant = extractAmmoMechanics(byName("Деревенант"));
  assert.equal(derevenant.onHitEffect?.kind, "anti_heal");
  assert.equal(derevenant.onHitEffect?.blocksHealingRounds, 2);
  assert.equal(derevenant.onHitEffect?.necronForcedPhaseOut, true);
  assert.ok(derevenant.condMods.length >= 1);

  // Remaining formerly text-only special ammo spot checks
  assert.equal(extractAmmoMechanics(byName("Субзвуковая")).silenced, true);
  assert.equal(extractAmmoMechanics(byName("Глитчшип")).onHitEffect?.kind, "scrapcode");
  assert.equal(extractAmmoMechanics(byName("Химпак")).onHitEffect?.kind, "chempak");
  assert.equal(extractAmmoMechanics(byName("Фторированное")).onHitEffect?.kind, "operator_hazard");
  assert.equal(extractAmmoMechanics(byName("Крыло Жнеца")).onHitEffect?.kind, "fear");
  assert.equal(extractAmmoMechanics(byName("Маркер Цели")).onHitEffect?.kind, "marker");
  assert.equal(extractAmmoMechanics(byName("Факел Ваула")).onHitEffect?.kind, "cryo_shatter");
  assert.equal(extractAmmoMechanics(byName("Вой")).onHitEffect?.kind, "sonic_shatter_glass");
  assert.equal(extractAmmoMechanics(byName("Солнечный Конденсатор")).onHitEffect?.timeMultiplier, 0.5);
  assert.equal(extractAmmoMechanics(byName("Световой Конденсатор / Light Capacitor")).onHitEffect?.timeMultiplier, 0.5);
  assert.equal(extractAmmoMechanics(byName("Батарея Тихого Света")).silenced, true);
  assert.equal(extractAmmoMechanics(byName("Вентилируемая Плазма")).onHitEffect?.kind, "shooter_smoke");
  assert.equal(extractAmmoMechanics(byName("Жидкий Солнечный Огонь")).damageSubtype, "Fl");
  assert.equal(extractAmmoMechanics(byName("Варп-Дизраптор")).ignoreShield, true);
  assert.equal(extractAmmoMechanics(byName("Варп-Дизраптор")).ignoreDaemonic, true);
  assert.equal(extractAmmoMechanics(byName("Спазм")).onHitEffect?.kind, "spasm");
  assert.equal(extractAmmoMechanics(byName("Vengeance Adhesive Cartridge / Картридж клейкой жидкости («Возмездие»)")).clipSet, 20);
  assert.equal(extractAmmoMechanics(byName("Vengeance Remote Micro-Cogitator / Микро-когитатор детонации гранаты («Возмездие»)")).onHitEffect?.kind, "remote_detonator");
});

// ============================================================================
// 4. HARDENING: STRICT L1 IMPORTS & ZERO CYRILLIC \b / \w REGEXES
// ============================================================================
test("Owned Wave 6C constants files obey strict L1 boundaries and avoid Cyrillic \\b / \\w regexes", () => {
  const owned = [
    "module/constants/necro-implants.mjs",
    "module/constants/scourge-natural-weapons.mjs",
    "module/constants/ammo-library.mjs",
    "module/constants/ammo.mjs"
  ];
  const impRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|import\s*\()\s*["']([^"']+)["']/g;
  const cyrWordBoundaryRe = /\\b[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\b|\\w[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\w/;

  for (const rel of owned) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok(!cyrWordBoundaryRe.test(src), `${rel} must not use \\b or \\w with Cyrillic`);
    impRe.lastIndex = 0;
    let m;
    while ((m = impRe.exec(src)) !== null) {
      assert.ok(m[1].startsWith("./"), `${rel} must only import L1 ./ constants, got ${m[1]}`);
    }
  }
});
