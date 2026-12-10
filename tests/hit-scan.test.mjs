// tests/hit-scan.test.mjs
// Регрессионные тесты реестра голографических WebP-сканов:
// все 44 картинки на диске, все 19 рас, все 18 субрас, все варианты Астартес
// (мировоззрение / боги / легион / Примарис / Терминатор) и выбор «в броне / без брони».

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { RACES, SUBRACES } from "../module/constants/races.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { prepareCharacterData } from "../module/data/derived/character.mjs";
import { SCAN_PROFILES, SUBRACE_SIGNATURES, resolveHitScan } from "../module/ui/hit-scan/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function makePreparedActor({ id = "prepared01", system = {}, items = [], flags = {} } = {}) {
  const base = structuredClone(SYSTEM_DEFAULTS.Actor.character);
  const merged = {
    ...base,
    ...system,
    armor: { ...(base.armor || {}), ...(system.armor || {}) },
    geneSeed: { ...(base.geneSeed || {}), ...(system.geneSeed || {}) }
  };
  const actor = {
    id,
    type: "character",
    name: "Prepared Test Subject",
    system: merged,
    items,
    effects: [],
    flags,
    getFlag(scope, key) {
      return this.flags?.[scope]?.[key];
    }
  };
  prepareCharacterData(actor);
  return actor;
}

function makeActor({ system = {}, items = [], id = "actor01" } = {}) {
  return {
    id,
    name: "Test Subject",
    system: {
      race: "human",
      subrace: "",
      alignment: "loyalist",
      patronGod: "undivided",
      bodyType: "male",
      archetype: "",
      geneSeed: {},
      absorption: { armorOnly: {}, toughnessBonus: 3 },
      ...system
    },
    items
  };
}

test("all registered SCAN_PROFILES reference real existing .webp files on disk", () => {
  const checked = new Set();
  for (const [key, prof] of Object.entries(SCAN_PROFILES)) {
    for (const field of ["src", "bareSrc"]) {
      const rel = prof[field];
      assert.ok(rel && rel.endsWith(".webp"), `${key}.${field} must be .webp`);
      const relLocal = rel.replace(/^systems\/warhammer-dbc\//, "");
      const full = path.join(ROOT, relLocal);
      assert.ok(fs.existsSync(full), `Missing scan asset for ${key}.${field}: ${relLocal}`);
      checked.add(relLocal);
    }
  }
  assert.ok(checked.size >= 56, `Expected at least 56 distinct scan assets, found ${checked.size}`);
});

test("every playable race in RACES resolves to a unique dedicated holographic WebP scan", () => {
  const raceKeys = Object.keys(RACES);
  assert.ok(raceKeys.length >= 19, `Expected >= 19 races, got ${raceKeys.length}`);
  const seenSrcs = new Set();
  for (const rk of raceKeys) {
    const scan = resolveHitScan(makeActor({ system: { race: rk } }), { previewMode: true });
    assert.ok(scan.key && SCAN_PROFILES[scan.key], `Race ${rk} resolved to unknown profile ${scan.key}`);
    assert.ok(scan.src.endsWith(".webp"), `Race ${rk} did not return a .webp src`);
    seenSrcs.add(scan.src);
  }
  assert.equal(seenSrcs.size, raceKeys.length, `Every playable race must have a unique WebP image (got ${seenSrcs.size}/${raceKeys.length})`);
});

test("every subrace in SUBRACES resolves to a unique WebP image distinct from its parent race", () => {
  const seenSubSrcs = new Set();
  for (const subKey of Object.keys(SUBRACES)) {
    const sig = SUBRACE_SIGNATURES[subKey];
    assert.ok(sig && sig.profile && SCAN_PROFILES[sig.profile], `Missing dedicated profile for subrace ${subKey}`);
    const parentRace =
      (subKey === "primaris" || subKey === "pureSeeded") ? "astartes"
      : ["slaangor", "pestigor", "khorngor", "tzaangor"].includes(subKey) ? "beastman"
      : ["truebornDrukhari", "mandrake", "wrack"].includes(subKey) ? "drukhari"
      : subKey === "eldanar" ? "azuriane"
      : subKey === "grayman" ? "halfEldar"
      : "human";
    const parentScan = resolveHitScan(makeActor({ system: { race: parentRace } }), { previewMode: true });
    const subScan = resolveHitScan(makeActor({ system: { race: parentRace, subrace: subKey } }), { previewMode: true });
    assert.equal(subScan.key, sig.profile, `Subrace ${subKey} resolved to ${subScan.key}, expected ${sig.profile}`);
    assert.notEqual(subScan.src, parentScan.src, `Subrace ${subKey} must visually differ from parent race ${parentRace}`);
    assert.ok(subScan.label.toLowerCase().includes(sig.label.toLowerCase()), `Subrace ${subKey} missing from label: ${subScan.label}`);
    seenSubSrcs.add(subScan.src);

    if (subKey !== "primaris" && subKey !== "pureSeeded") {
      const bareSub = resolveHitScan(makeActor({ id: `bare-${subKey}`, system: { race: parentRace, subrace: subKey }, items: [] }));
      assert.equal(bareSub.src, subScan.src, `Unarmored subrace ${subKey} should still display its dedicated subrace silhouette`);
    }
  }
  assert.equal(seenSubSrcs.size, Object.keys(SUBRACES).length, "All subraces must have distinct WebP images");
});

test("Astartes scans adapt to alignment, Chaos Gods, Primaris, Terminator armor and VIII Legion", () => {
  const cases = [
    { name: "Loyalist Mk-VII",  sys: { race: "astartes", alignment: "loyalist" },                         items: [], expect: "astartes" },
    { name: "Primaris Mk-X",    sys: { race: "astartes", alignment: "loyalist", subrace: "primaris" },    items: [], expect: "astartes-primaris" },
    { name: "Renegade Mk-VI",   sys: { race: "astartes", alignment: "renegade" },                         items: [], expect: "astartes-renegade" },
    { name: "Chaos Undivided",  sys: { race: "astartes", alignment: "heretic", patronGod: "undivided" },  items: [], expect: "astartes-chaos" },
    { name: "Khorne Berzerker", sys: { race: "astartes", alignment: "heretic", patronGod: "khorne" },     items: [], expect: "astartes-khorne" },
    { name: "Nurgle Plague",    sys: { race: "astartes", alignment: "heretic", patronGod: "nurgle" },     items: [], expect: "astartes-nurgle" },
    { name: "Tzeentch Rubric",  sys: { race: "astartes", alignment: "heretic", patronGod: "tzeentch" },   items: [], expect: "astartes-tzeentch" },
    { name: "Slaanesh Noise",   sys: { race: "astartes", alignment: "heretic", patronGod: "slaanesh" },   items: [], expect: "astartes-slaanesh" },
    { name: "Night Lords VIII", sys: { race: "astartes", alignment: "heretic", geneSeed: { legion: "VIII" } }, items: [], expect: "astartes-nightlords" },
    { name: "Terminator Armor", sys: { race: "astartes", alignment: "loyalist" }, items: [{ name: "Терминаторская Броня Индомитус", type: "armor", system: { equipped: true, armorType: "power", head: 14, body: 14, leftArm: 14, rightArm: 14, leftLeg: 14, rightLeg: 14 } }], expect: "astartes-terminator" }
  ];
  for (const c of cases) {
    const scan = resolveHitScan(makeActor({ system: c.sys, items: c.items }), { previewMode: true });
    assert.equal(scan.key, c.expect, `${c.name}: expected ${c.expect}, got ${scan.key}`);
  }
});

test("resolveHitScan switches cleanly between bare and armored WebP images based on equipped armor", () => {
  const bareHuman = resolveHitScan(makeActor({ id: "h1", system: { race: "human" }, items: [] }));
  assert.equal(bareHuman.isArmored, false);
  assert.ok(bareHuman.src.endsWith("scan-human-bare.webp"));

  const armoredHuman = resolveHitScan(makeActor({
    id: "h2",
    system: { race: "human" },
    items: [{ name: "Флак Броня", type: "armor", system: { equipped: true, armorType: "flak", head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 } }]
  }));
  assert.equal(armoredHuman.isArmored, true);
  assert.ok(armoredHuman.src.endsWith("scan-human.webp"));

  const bareMarine = resolveHitScan(makeActor({ id: "sm1", system: { race: "astartes", alignment: "heretic", patronGod: "khorne" }, items: [] }));
  assert.equal(bareMarine.isArmored, false);
  assert.ok(bareMarine.src.endsWith("scan-astartes-bare.webp"));

  const armoredMarine = resolveHitScan(makeActor({
    id: "sm2",
    system: { race: "astartes", alignment: "heretic", patronGod: "khorne" },
    items: [{ name: "Силовая Броня", type: "armor", system: { equipped: true, armorType: "power", head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 } }]
  }));
  assert.equal(armoredMarine.isArmored, true);
  assert.ok(armoredMarine.src.endsWith("scan-astartes-khorne.webp"));
});

test("resolveHitScan on real prepareCharacterData actors: Black Carapace, Natural Armour & Shields do not falsely trigger armored scan", () => {
  // 1. Unarmored Space Marine: real prepareCharacterData populates Black Carapace (armorOnly.body === 4)
  const bareMarine = makePreparedActor({
    id: "real-sm-bare",
    system: { race: "astartes", alignment: "loyalist" },
    items: []
  });
  assert.equal(bareMarine.system.physio?.carapace, true);
  assert.equal(bareMarine.system.absorption.armorOnly.body, 4, "Black Carapace contributes 4 AP to body armorOnly");
  const bareMarineScan = resolveHitScan(bareMarine);
  assert.equal(bareMarineScan.key, "astartes");
  assert.equal(bareMarineScan.isArmored, false);
  assert.ok(bareMarineScan.src.endsWith("scan-astartes-bare.webp"));

  // 2. Unarmored actor with Natural Armour trait: armorOnly > 0 on all zones, still bare
  const naturalArmourActor = makePreparedActor({
    id: "real-natural-bare",
    system: { race: "human" },
    items: [{
      id: "tr-nat",
      name: "Natural Armour / Природная Броня",
      type: "trait",
      system: { hasRating: true, rating: 4, effects: { armourAll: 4 } }
    }]
  });
  assert.equal(naturalArmourActor.system.absorption.armorOnly.body, 4);
  const natScan = resolveHitScan(naturalArmourActor);
  assert.equal(natScan.isArmored, false);
  assert.ok(natScan.src.endsWith("scan-human-bare.webp"));

  // 3. Unarmored actor with equipped Hand Shield and Force Shield only: shieldArmor & armorOnly > 0, still bare
  const shieldOnlyActor = makePreparedActor({
    id: "real-shield-bare",
    system: { race: "human" },
    items: [
      {
        id: "w-shield",
        name: "Боевой Щит / Combat Shield",
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: "melee",
          shieldAP: 4,
          shieldZones: "Т+Р1",
          weaponProps: [{ key: "defensive", rating: 0 }]
        }
      },
      {
        id: "ff-rosarius",
        name: "Розарий / Rosarius",
        type: "forcefield",
        system: { equipped: true, active: true, protectionRating: 50, overload: 10 }
      }
    ]
  });
  assert.equal(shieldOnlyActor.system.shieldArmor.body, 4);
  assert.equal(shieldOnlyActor.system.absorption.armorOnly.body, 4);
  const shieldScan = resolveHitScan(shieldOnlyActor);
  assert.equal(shieldScan.isArmored, false);
  assert.ok(shieldScan.src.endsWith("scan-human-bare.webp"));

  // 4. Space Marine with equipped Power Armor: armored scan
  const armoredMarine = makePreparedActor({
    id: "real-sm-pa",
    system: { race: "astartes", alignment: "loyalist" },
    items: [{
      id: "ar-pa",
      name: "Силовая Броня Mk-VII",
      type: "armor",
      system: { equipped: true, armorType: "power", head: 8, body: 10, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8 }
    }]
  });
  assert.ok(armoredMarine.system.absorption.armorOnly.body >= 10);
  const paScan = resolveHitScan(armoredMarine);
  assert.equal(paScan.key, "astartes");
  assert.equal(paScan.isArmored, true);
  assert.ok(paScan.src.endsWith("scan-astartes.webp"));
});

test("resolveHitScan on real prepareCharacterData actors: unarmored female Psyker & Techpriest use scan-human-female-bare.webp", () => {
  const femPsyker = makePreparedActor({
    id: "real-fem-psy",
    system: { race: "human", bodyType: "female", isPsyker: true },
    items: []
  });
  const psyScan = resolveHitScan(femPsyker);
  assert.equal(psyScan.key, "psyker");
  assert.equal(psyScan.isArmored, false);
  assert.ok(psyScan.src.endsWith("scan-human-female-bare.webp"));

  const femTech = makePreparedActor({
    id: "real-fem-tech",
    system: { race: "human", bodyType: "female", isTechpriest: true },
    items: []
  });
  const techScan = resolveHitScan(femTech);
  assert.equal(techScan.key, "mechanicus");
  assert.equal(techScan.isArmored, false);
  assert.ok(techScan.src.endsWith("scan-human-female-bare.webp"));

  const femChaosTech = makePreparedActor({
    id: "real-fem-chaos-tech",
    system: { race: "human", bodyType: "female", isTechpriest: true, alignment: "heretic" },
    items: []
  });
  const chaosTechScan = resolveHitScan(femChaosTech);
  assert.equal(chaosTechScan.key, "mechanicus-chaos");
  assert.equal(chaosTechScan.isArmored, false);
  assert.ok(chaosTechScan.src.endsWith("scan-human-female-bare.webp"));

  // Equipping armor switches female Techpriest to armored mechanicus silhouette
  const armoredFemTech = makePreparedActor({
    id: "real-fem-tech-armored",
    system: { race: "human", bodyType: "female", isTechpriest: true },
    items: [{
      id: "ar-flak",
      name: "Флак Броня",
      type: "armor",
      system: { equipped: true, armorType: "flak", head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 }
    }]
  });
  const armoredTechScan = resolveHitScan(armoredFemTech);
  assert.equal(armoredTechScan.isArmored, true);
  assert.ok(armoredTechScan.src.endsWith("scan-mechanicus.webp"));
});
