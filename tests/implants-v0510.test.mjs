import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import { DRUKHARI_BIOIMPLANTS } from "../module/constants/drukhari-bio.mjs";
import { NECRO_IMPLANTS } from "../module/constants/necro-implants.mjs";
import { GEAR_ITEM_TYPES } from "../module/constants/items.mjs";
import {
  implantMech,
  resolveImplantEffects,
  formatImplantAutoChips
} from "../module/constants/implant-mechanics.mjs";
import { collectItemSkillBonuses } from "../module/combat/armor-mods.mjs";
import { buildShieldData } from "../module/sheets/helpers/combat-gear.mjs";
import { applyCharacterContext } from "../module/sheets/item/context-character.mjs";
import { getCharacteristicBonus } from "../module/automation/apps/elite-engine-hub.mjs";
import { buildEnhancedPsyOpposedData } from "../module/automation/combat/chat-actions/psy-defense.mjs";
import { grantResolvedEliteGear } from "../module/automation/rules/elite-gear.mjs";
import {
  buildCanonicalCatalog,
  resolveCanonicalItem,
  planActorSync
} from "../module/seed/world-sync.mjs";

function makeActor(items = [], overrides = {}) {
  const sys = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  for (const ck of Object.keys(sys.characteristics)) {
    sys.characteristics[ck].base = 40;
    sys.characteristics[ck].advance = 0;
    sys.characteristics[ck].improvement = 0;
    sys.characteristics[ck].supernatural = 0;
  }
  if (overrides.system) Object.assign(sys, overrides.system);
  const itemObjs = items.map((it, idx) => {
    const flags = structuredClone(it.flags || {});
    if (it._installed !== undefined) {
      flags["warhammer-dbc"] = { ...(flags["warhammer-dbc"] || {}), installed: Boolean(it._installed) };
    }
    if (it._bodySide) {
      flags["warhammer-dbc"] = { ...(flags["warhammer-dbc"] || {}), bodySide: it._bodySide };
    }
    return {
      id: it.id || `it${idx}`,
      _id: it.id || `it${idx}`,
      type: it.type || "implant",
      name: it.name,
      img: it.img || "icons/svg/item-bag.svg",
      system: structuredClone(it.system || {}),
      flags,
      getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
    };
  });
  const col = Object.assign([...itemObjs], {
    contents: itemObjs,
    get(id) { return itemObjs.find(x => x.id === id) || null; },
    filter(fn) { return itemObjs.filter(fn); },
    find(fn) { return itemObjs.find(fn); },
    some(fn) { return itemObjs.some(fn); }
  });
  return {
    id: overrides.id || "act1",
    name: overrides.name || "Test Subject",
    type: "character",
    isOwner: true,
    system: sys,
    items: col,
    flags: overrides.flags || {},
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
}

function libImplant(re, category = null) {
  const hit = IMPLANT_LIBRARY.find(i => re.test(i.name) && (!category || i.system?.category === category));
  assert.ok(hit, `Implant not found for ${re}`);
  return hit;
}

test("v0.5.10 Implants: stat value vs Unnatural bonus vs T.b soak-only isolation", () => {
  // 1. Custom +20 Ag in charValueBonuses gives +20 to Ag total (40 -> 60, bonus 6), NOT +20 to Ag.b!
  const customAg = {
    name: "Custom Ag Boost",
    type: "implant",
    _installed: true,
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.implant),
      effects: {
        ...structuredClone(SYSTEM_DEFAULTS.Item.implant.effects),
        charValueBonuses: [{ stat: "ag", value: 20 }]
      }
    }
  };
  const a1 = makeActor([customAg]);
  prepareCharacterData(a1);
  assert.equal(a1.system.characteristics.ag.total, 60);
  assert.equal(a1.system.characteristics.ag.bonus, 6);

  // 2. Bionic Heart: Comm.Q gives 0; Good.Q/Best.Q gives +1 T.b torso soak ONLY (NOT char.t.bonus!)
  const heart = libImplant(/Bionic Heart|Бионическое Сердце/i, "bionic");
  const aHeartComm = makeActor([{ ...heart, system: { ...structuredClone(heart.system), quality: "common" }, _installed: true }]);
  prepareCharacterData(aHeartComm);
  assert.equal(aHeartComm.system.characteristics.t.bonus, 4, "Bionic Heart Comm.Q must not raise T.b");
  assert.equal(aHeartComm.system.absorption.body, 4);
  assert.equal(aHeartComm.system.absorption.head, 4);

  const aHeartGood = makeActor([{ ...heart, system: { ...structuredClone(heart.system), quality: "good" }, _installed: true }]);
  prepareCharacterData(aHeartGood);
  assert.equal(aHeartGood.system.characteristics.t.bonus, 4, "Bionic Heart Good.Q must NOT alter char.t.bonus (Unnatural T)");
  assert.equal(aHeartGood.system.fatigue.max, 8, "Bionic Heart Good.Q must NOT inflate Fatigue max");
  assert.equal(aHeartGood.system.absorption.tbByZone.body, 5, "Bionic Heart Good.Q adds +1 T.b soak to torso");
  assert.equal(aHeartGood.system.absorption.tbByZone.head, 4, "Bionic Heart Good.Q does not add soak to head");
  assert.equal(aHeartGood.system.absorption.body, 5);
  assert.equal(aHeartGood.system.absorption.head, 4);

  // 3. Ossified Engine & Reinforced Skeleton: soak-only T.b (NOT Unnatural T!)
  const ossified = libImplant(/Ossified Engine|Окостенелый Двигатель/i, "bioimplant");
  const aOss = makeActor([{ ...ossified, _installed: true }]);
  prepareCharacterData(aOss);
  assert.equal(aOss.system.characteristics.t.bonus, 4, "Ossified Engine must NOT grant Unnatural T (+3)");
  assert.equal(aOss.system.fatigue.max, 8, "Ossified Engine must NOT inflate Fatigue max");
  assert.equal(aOss.system.absorption.tbByZone.head, 7);
  assert.equal(aOss.system.absorption.tbByZone.body, 7);
  assert.equal(aOss.system.absorption.body, 7);

  const skel = libImplant(/Reinforced Skeleton|Усиленный Скелет/i, "bioimplant");
  const aSkelBest = makeActor([{ ...skel, system: { ...structuredClone(skel.system), quality: "best" }, _installed: true }]);
  prepareCharacterData(aSkelBest);
  assert.equal(aSkelBest.system.characteristics.t.bonus, 4, "Reinforced Skeleton must NOT grant Unnatural T (+1)");
  assert.equal(aSkelBest.system.absorption.tbByZone.body, 5);
  assert.equal(aSkelBest.system.traitSpeedMod, 0, "Reinforced Skeleton Best.Q removes -1 SPD defect");

  // 4. Bionic Arm (Legion): arm-only, must NOT add +4 global Unnatural S
  const legionArm = libImplant(/Bionic Arm \(Legion\)/i, "bionic");
  const aArm = makeActor([{ ...legionArm, _installed: true }]);
  prepareCharacterData(aArm);
  assert.equal(aArm.system.characteristics.s.bonus, 4, "Bionic Arm (Legion) must NOT grant +4 global S.b");
});

test("v0.5.10 Implants: Quality scaling, Synthmuscle floor, Maximus sizeMin & Crux Machine AP", () => {
  // 1. Cortical Implant & Flesh-Crafted Cortex: Good.Q/Best.Q only
  const cortical = libImplant(/Cortical Implant|Кортикальный Имплант/i, "bionic");
  const aCortComm = makeActor([{ ...cortical, system: { ...structuredClone(cortical.system), quality: "common" }, _installed: true }]);
  prepareCharacterData(aCortComm);
  assert.equal(aCortComm.system.characteristics.int.bonus, 4, "Cortical Comm.Q gives no Unnatural Int");

  const aCortGood = makeActor([{ ...cortical, system: { ...structuredClone(cortical.system), quality: "good" }, _installed: true }]);
  prepareCharacterData(aCortGood);
  assert.equal(aCortGood.system.characteristics.int.bonus, 6, "Cortical Good.Q gives +2 Unnatural Int");

  // 2. Synthmuscle: Comm.Q = floor 2, Good.Q = floor 4 + (-10 Ag), Best.Q = floor 4 (no Ag penalty);
  // does NOT stack additively on top of higher Unnatural S(4)
  const synth = libImplant(/Synthmuscle|Синтемускул/i, "cybernetic");
  const aSynthComm = makeActor([{ ...synth, system: { ...structuredClone(synth.system), quality: "common" }, _installed: true }]);
  prepareCharacterData(aSynthComm);
  assert.equal(aSynthComm.system.characteristics.s.bonus, 6, "Synthmuscle Comm.Q grants Unnatural S(2): 4+2=6");

  const aSynthGood = makeActor([{ ...synth, system: { ...structuredClone(synth.system), quality: "good" }, _installed: true }]);
  prepareCharacterData(aSynthGood);
  assert.equal(aSynthGood.system.characteristics.s.bonus, 8, "Synthmuscle Good.Q grants Unnatural S(4): 4+4=8");
  assert.equal(aSynthGood.system.characteristics.ag.total, 30, "Synthmuscle Good.Q applies -10 Ag");

  const aSynthBest = makeActor([{ ...synth, system: { ...structuredClone(synth.system), quality: "best" }, _installed: true }]);
  prepareCharacterData(aSynthBest);
  assert.equal(aSynthBest.system.characteristics.s.bonus, 8, "Synthmuscle Best.Q grants Unnatural S(4): 4+4=8");
  assert.equal(aSynthBest.system.characteristics.ag.total, 40, "Synthmuscle Best.Q has no Ag penalty");

  // With existing Unnatural S (4), Comm.Q Synthmuscle (floor 2) must NOT raise it to 6!
  const aSynthMarine = makeActor([
    { type: "trait", name: "Unnatural S (4)", system: { effects: { charBonusStat: "s", charBonusValue: 4 } } },
    { ...synth, system: { ...structuredClone(synth.system), quality: "common" }, _installed: true }
  ]);
  prepareCharacterData(aSynthMarine);
  assert.equal(aSynthMarine.system.characteristics.s.bonus, 8, "Synthmuscle Comm.Q must NOT stack on top of Unnatural S(4)");

  // 3. Drukhari bioimplants quality defects vanish at Best.Q & Best.Q upgrades apply
  const myo = libImplant(/Myokinetic Fibers|Миокинетические Волокна/i, "bioimplant");
  const aMyoBest = makeActor([{ ...myo, system: { ...structuredClone(myo.system), quality: "best" }, _installed: true }]);
  prepareCharacterData(aMyoBest);
  assert.equal(aMyoBest.system.characteristics.s.bonus, 10, "Myokinetic Fibers Best.Q: Unnatural S(+6) -> 4+6=10");
  assert.equal(aMyoBest.system.characteristics.ag.total, 70, "Myokinetic Fibers Best.Q: +30 Ag -> 40+30=70");

  const rib = libImplant(/Ribcage Carapace|Реберный Панцирь/i, "bioimplant");
  const aRibBest = makeActor([{ ...rib, system: { ...structuredClone(rib.system), quality: "best" }, _installed: true }]);
  prepareCharacterData(aRibBest);
  assert.equal(aRibBest.system.characteristics.ag.total, 40, "Ribcage Carapace Best.Q removes -10 Ag defect");
  assert.equal(aRibBest.system.traitSpeedMod, 0, "Ribcage Carapace Best.Q removes -1 SPD defect");
  assert.equal(aRibBest.system.absorption.armorOnly.body, 6, "Ribcage Carapace Best.Q grants NA(6) torso");
  assert.equal(aRibBest.system.absorption.armorOnly.leftArm, 6, "Ribcage Carapace Best.Q grants NA(6) arms");
  assert.equal(aRibBest.system.absorption.armorOnly.head, 0, "Ribcage Carapace does not armor head");

  // 4. Crux Mechanicus uses Machine (+2), NOT additive armourAll (competes with Natural Armour)
  const crux = libImplant(/Crux Mechanicus|Крукс Механикус/i, "skitarii");
  const aCrux = makeActor([
    { ...crux, _installed: true },
    { type: "trait", name: "Natural Armour (4)", system: { effects: { naturalArmour: 4 } } }
  ]);
  prepareCharacterData(aCrux);
  assert.equal(aCrux.system.absorption.armorOnly.body, 4, "Crux Machine(2) competes with Natural Armour(4) -> max 4, not 6");

  // 5. Maximus sizeMin = 1 (does not add +1 if already Size >= 1)
  const maximus = libImplant(/^Maximus\s*\//i);
  const aMaxSmall = makeActor([{ ...maximus, _installed: true }], { system: { size: 0 } });
  prepareCharacterData(aMaxSmall);
  assert.equal(aMaxSmall.system.sizeTotal, 1, "Maximus raises Size 0 to Size 1");
  const aMaxBig = makeActor([{ ...maximus, _installed: true }], { system: { size: 2 } });
  prepareCharacterData(aMaxBig);
  assert.equal(aMaxBig.system.sizeTotal, 2, "Maximus does NOT add +1 to already Size 2 actor");

  // 6. Scapuli Superior grants Flyer (10)
  const scapuli = libImplant(/Scapuli Superior|Скапули Супериор/i, "skitarii");
  const aScap = makeActor([{ ...scapuli, _installed: true }]);
  prepareCharacterData(aScap);
  assert.equal(aScap.system.itemFlyerRating, 10);

  // 7. Two bionic arms without bodySide alternate rightArm and leftArm (+2 each, NOT +4 on rightArm!)
  const bArm = libImplant(/Bionic Arm \(Standard\)/i, "bionic");
  const aTwoArms = makeActor([
    { id: "ba1", ...bArm, _installed: true },
    { id: "ba2", ...bArm, _installed: true }
  ]);
  prepareCharacterData(aTwoArms);
  assert.equal(aTwoArms.system.absorption.armorOnly.rightArm, 2);
  assert.equal(aTwoArms.system.absorption.armorOnly.leftArm, 2);
});

test("v0.5.10 Implants: Cross-faction isolation, GM edit preservation, uninstalled gates & UI context", () => {
  // 1. Cross-faction implantMech isolation: bioimplants & wraithbone resolve to their OWN faction entries (never Imperial bleed-through)
  const bioCortex = implantMech("Flesh-Crafted Cortex / Биологический Кортикальный Имплант", "bioimplant");
  assert.equal(bioCortex?.category, "bioimplant", "Flesh-Crafted Cortex matches bioimplant entry, not Imperial Cortical Implant");
  assert.ok(!/Haywire отключает/i.test(bioCortex?.note || ""), "Bioimplant cortex does not inherit Imperial Haywire note");
  const bioResp = implantMech("Folding Respirator Mask / Складная Маска-Респиратор", "bioimplant");
  assert.equal(bioResp?.category, "bioimplant");
  const bioVoid = implantMech("Voidskin / Пустотная Кожа", "bioimplant");
  assert.equal(bioVoid?.category, "bioimplant");
  assert.ok(/вакуум до 1 ч/i.test(bioVoid?.note || ""), "Bioimplant Voidskin matches Drukhari bio entry, not Imperial cybernetic");
  const wbArm = implantMech("Эльдарская Психокостяная Бионическая Рука", "bionic");
  assert.equal(wbArm?.allowWraithbone, true, "Wraithbone Arm matches dedicated Wraithbone entry, not Imperial Bionic Arm");
  assert.ok(/Варп-оружия/i.test(wbArm?.note || ""));
  assert.ok(implantMech("Neuroconnector Crown / Корона Нейроннекторов", "cybernetic"));

  // 2. GM manual edits on system.effects are preserved (never silently overridden by quality rule)
  const customHeart = {
    name: "Bionic Heart / Бионическое Сердце",
    type: "implant",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.implant),
      category: "bionic",
      quality: "good",
      effects: {
        ...structuredClone(SYSTEM_DEFAULTS.Item.implant.effects),
        tbAbsorptionBody: 3
      }
    }
  };
  assert.equal(resolveImplantEffects(customHeart).tbAbsorptionBody, 3);

  // 3. Sheet context uses resolveImplantEffects & flags legacy fields cleanly
  const ctxGood = { system: structuredClone(libImplant(/Bionic Heart/i, "bionic").system) };
  ctxGood.system.quality = "good";
  applyCharacterContext({ name: "Bionic Heart / Бионическое Сердце", type: "implant", system: ctxGood.system }, ctxGood);
  assert.ok(ctxGood.implantMech?.auto?.some(c => /T\.b поглощ/i.test(c)), "Sheet auto chips show torso T.b soak for Good.Q Bionic Heart");
  assert.equal(ctxGood.hasLegacyCharBonus, false);

  const legacyItem = {
    name: "Homebrew Implant",
    type: "implant",
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.implant),
      effects: { ...structuredClone(SYSTEM_DEFAULTS.Item.implant.effects), charBonusStat: "ag", charBonusValue: 20 }
    }
  };
  const ctxLegacy = { system: structuredClone(legacyItem.system) };
  applyCharacterContext(legacyItem, ctxLegacy);
  assert.equal(ctxLegacy.hasLegacyCharBonus, true);

  // 4. Uninstalled implants are ignored by derived stats, shields, elite-engine-hub, psy-defense, and skill bonuses
  const warPlate = libImplant(/Skitarii War Plate|Боевые Латы Скитарии/i, "skitarii");
  const crux = libImplant(/Crux Mechanicus/i, "skitarii");
  const psyHoodImp = {
    id: "ph1",
    name: "Psychic Hood / Психический Капюшон",
    type: "implant",
    _installed: false,
    system: { ...structuredClone(SYSTEM_DEFAULTS.Item.implant), installed: "голова" }
  };
  const skillImp = {
    id: "sk1",
    name: "Custom Skill Implant",
    type: "implant",
    _installed: false,
    system: {
      ...structuredClone(SYSTEM_DEFAULTS.Item.implant),
      bonuses: [{ skill: "awareness", value: 15, cond: "" }]
    }
  };
  const stowedActor = makeActor([
    { ...warPlate, _installed: false },
    { ...crux, _installed: false },
    psyHoodImp,
    skillImp
  ]);
  prepareCharacterData(stowedActor);
  assert.equal(stowedActor.system.characteristics.s.bonus, 4, "Uninstalled Crux Mechanicus gives no Unnatural S");
  assert.equal(buildShieldData(stowedActor).gearForcefields.length, 0, "Uninstalled implant shield hidden from forcefields");
  assert.equal(getCharacteristicBonus(stowedActor, "s"), 4, "elite-engine-hub ignores uninstalled implants");
  assert.equal(buildEnhancedPsyOpposedData(stowedActor).hasPsychicHood, false, "psy-defense ignores uninstalled implant Psychic Hood");
  assert.equal(collectItemSkillBonuses(stowedActor, { skillKey: "awareness" }).flatBonus, 0, "Uninstalled implant skill bonus inactive");

  // Once installed, skill bonus & shield activate
  skillImp._installed = true;
  const instActor = makeActor([
    { ...warPlate, _installed: true },
    { ...skillImp, _installed: true }
  ]);
  assert.equal(buildShieldData(instActor).gearForcefields.length, 1, "Installed implant shield appears in forcefields");
  assert.equal(collectItemSkillBonuses(instActor, { skillKey: "awareness" }).flatBonus, 15, "Installed implant skill bonus active");
});

test("v0.5.10 Implants: Anti-duplication (elite-gear, world-sync Voidskin, GEAR_ITEM_TYPES, NECRO_IMPLANTS schema)", async () => {
  assert.ok(GEAR_ITEM_TYPES.includes("implant"), "GEAR_ITEM_TYPES includes implant");

  // NECRO_IMPLANTS all carry complete canonical effects keys
  for (const ni of NECRO_IMPLANTS) {
    assert.ok(Array.isArray(ni.system.effects.charValueBonuses), `${ni.name} has charValueBonuses array`);
    assert.equal(typeof ni.system.effects.tbAbsorption, "number", `${ni.name} has tbAbsorption`);
  }

  // World-sync disambiguates Voidskin cybernetic vs Drukhari bioimplant
  const cat = buildCanonicalCatalog({ implants: IMPLANT_LIBRARY });
  const oldCoreVoidskin = {
    id: "v1",
    type: "implant",
    name: "Voidskin / Пустотная Кожа",
    system: { category: "cybernetic", effects: {} }
  };
  const resolvedCore = resolveCanonicalItem(oldCoreVoidskin, cat);
  assert.equal(resolvedCore?.canonical?.name, "Voidskin / Пустотная Кожа (Кибернетика)");
  assert.equal(resolvedCore?.canonical?.system?.category, "cybernetic");

  const bioVoidskin = {
    id: "v2",
    type: "implant",
    name: "Voidskin / Пустотная Кожа",
    system: { category: "bioimplant", effects: {} }
  };
  const resolvedBio = resolveCanonicalItem(bioVoidskin, cat);
  assert.equal(resolvedBio?.canonical?.name, "Voidskin / Пустотная Кожа");
  assert.equal(resolvedBio?.canonical?.system?.category, "bioimplant");

  // World-sync cleans up v0.5.9 erroneous charBonusStat on Bionic Heart
  const heartCanon = libImplant(/Bionic Heart/i, "bionic");
  const staleHeartActor = makeActor([{
    id: "bh1",
    type: "implant",
    name: heartCanon.name,
    system: {
      ...structuredClone(heartCanon.system),
      effects: { ...structuredClone(SYSTEM_DEFAULTS.Item.implant.effects), charBonusStat: "t", charBonusValue: 1 }
    }
  }]);
  const syncPlan = planActorSync(staleHeartActor, cat);
  assert.ok(syncPlan.itemUpdates.length >= 1, "world-sync detects stale v0.5.9 Bionic Heart effects");
  assert.equal(syncPlan.itemUpdates[0]["system.effects"].charBonusValue, 0);

  // Elite gear grants implants installed=true and does NOT duplicate non-paired implants already on actor
  const createdBatches = [];
  const cortexDoc = libImplant(/Cortical Implant/i, "bionic");
  const actorWithCortex = makeActor([{ ...cortexDoc, _installed: true }]);
  actorWithCortex.createEmbeddedDocuments = async (_type, docs) => {
    createdBatches.push(...docs);
    return docs;
  };
  await grantResolvedEliteGear(actorWithCortex, "Кортикальный Имплант, Бионическое Сердце", {
    eliteName: "Test Elite",
    grantFlag: "test-elite",
    packDocsMap: { implants: [cortexDoc, heartCanon] },
    postChat: false
  });
  assert.equal(createdBatches.length, 1, "Already-owned Cortical Implant is NOT duplicated");
  assert.equal(createdBatches[0].name, heartCanon.name);
  assert.equal(createdBatches[0].flags["warhammer-dbc"].installed, true, "Newly granted elite implant is marked installed");

  // Templates & Surgeon static invariants
  const surgeonSrc = fs.readFileSync(path.resolve("module/apps/surgeon.mjs"), "utf8");
  assert.match(surgeonSrc, /fullbody/, "Surgeon supports fullbody implants");
  assert.match(surgeonSrc, /_busy/, "Surgeon guards against async double-install race");

  const implantHbs = fs.readFileSync(path.resolve("templates/item/parts/implant.hbs"), "utf8");
  const valIdx = implantHbs.indexOf("cvbonus-add");
  const unIdx = implantHbs.indexOf("cbonus-add");
  assert.ok(valIdx > 0 && unIdx > valIdx, "implant.hbs renders stat VALUE bonuses BEFORE Unnatural bonuses");
  assert.match(implantHbs, /implant-legacy-to-val/, "implant.hbs provides one-click migration from legacy charBonusStat");
});
