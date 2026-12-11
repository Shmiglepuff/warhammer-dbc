import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { classifyImplant } from "../module/constants/body-map.mjs";
import { IMPLANT_LIBRARY } from "../module/constants/implants.mjs";
import {
  SURGEON_SYSTEMS,
  mergeImplantCatalog,
  buildSurgeonCatalogView,
  pickFreeBodySide,
  prepareImplantCreationData,
  splitImplantTitle
} from "../module/apps/surgeon-catalog.mjs";
import { buildBioscan } from "../module/sheets/bioscan.mjs";
import {
  MAX_MECHADENDRITES,
  resolveMechadendritePresets,
  resolveSingleMechadendritePreset
} from "../module/sheets/bioscan-mechadendrites.mjs";

test("System Settings .whs-stage is isolated from Ship HUD .whs4 rules", () => {
  const shipCss = fs.readFileSync(path.resolve("styles/cog/cog-ship-hud.css"), "utf8");
  const settingsCss = fs.readFileSync(path.resolve("styles/ui/system-settings.css"), "utf8");

  assert.doesNotMatch(
    shipCss,
    /(?:^|\n)\s*\.whs-stage\s*\{/,
    "cog-ship-hud.css must scope .whs-stage under .whs4 so it cannot break #wh-settings-hub"
  );
  assert.match(shipCss, /\.whs4\s+\.whs-stage\s*\{/, "Ship HUD scopes .whs-stage under .whs4");
  assert.match(
    settingsCss,
    /#wh-settings-hub\.wh-settings-hub\s+\.whs-stage\s*\{[\s\S]*?width:\s*auto;[\s\S]*?height:\s*auto;[\s\S]*?pointer-events:\s*auto;/,
    "system-settings.css explicitly isolates .whs-stage dimensions and pointer events"
  );
});

test("classifyImplant covers >98% of all canonical implants with safe bionic arm/leg mapping", () => {
  let unclassified = 0;
  for (const imp of IMPLANT_LIBRARY) {
    const kind = classifyImplant(imp.name, imp.system?.installed, imp.system?.category)?.kind || null;
    if (!kind) unclassified++;
  }
  assert.ok(unclassified <= 3, `Expected <=3 unclassified implants, got ${unclassified}`);

  // All category="mechadendrite" items land in mechadendrite (never arms/legs/null)
  for (const imp of IMPLANT_LIBRARY.filter(i => i.system?.category === "mechadendrite")) {
    assert.equal(
      classifyImplant(imp.name, imp.system?.installed, imp.system?.category)?.kind,
      "mechadendrite",
      `${imp.name} must classify as mechadendrite`
    );
  }

  // Non-limb bionics must NOT classify as arm/leg
  assert.equal(classifyImplant("Bionic Hearing / Бионический Слух", "", "bionic")?.kind, "cranial");
  assert.equal(classifyImplant("Bionic Scent / Бионический Нюх", "", "bionic")?.kind, "respirator");
  assert.equal(classifyImplant("Bionic Eye / Бионический Глаз", "", "bionic")?.kind, "eye");
  assert.equal(classifyImplant("Bionic Heart / Бионическое Сердце", "", "bionic")?.kind, "heart");
  assert.equal(classifyImplant("Artisan Bionic Arm", "", "bionic")?.kind, "arm");

  // Bilingual Russian-first Aeldari names split cleanly to Russian primary title
  const aeldariArm = splitImplantTitle("Эльдарская Психокостяная Бионическая Рука / Eldar Wraithbone Bionic Arm");
  assert.equal(aeldariArm.ru, "Эльдарская Психокостяная Бионическая Рука");
  assert.equal(aeldariArm.en, "Eldar Wraithbone Bionic Arm");
});

test("Surgeon catalog merges pack + library + world items without duplicates and disambiguates Voidskin", () => {
  const partialPack = [
    {
      uuid: "Compendium.warhammer-dbc.implants.Item.pack01",
      name: "Bionic Eye / Бионический Глаз",
      type: "implant",
      img: "icons/svg/item-bag.svg",
      system: { category: "bionic", quality: "common", effect: "Пак-версия" }
    },
    {
      uuid: "Compendium.warhammer-dbc.implants.Item.pack02",
      name: "Custom Pack Optic / Реликтовый Окуляр",
      type: "implant",
      img: "icons/svg/item-bag.svg",
      system: { category: "archeotech", quality: "best", installed: "глаз", effect: "Археотех-глаз" }
    }
  ];
  const worldDocs = [
    {
      id: "w1",
      uuid: "Item.w1",
      name: "Кастомный ГМ-Имплант Сердца",
      type: "implant",
      img: "icons/svg/item-bag.svg",
      system: { category: "archeotech", quality: "best", installed: "сердце", effect: "+20 T" }
    }
  ];

  const merged = mergeImplantCatalog({ packDocs: partialPack, libraryDocs: IMPLANT_LIBRARY, worldDocs });
  assert.equal(merged.entries.length, IMPLANT_LIBRARY.length + 2, "Includes all canonical implants + pack custom + world item");

  // Pack entry wins for Bionic Eye without duplicating from IMPLANT_LIBRARY
  const bionicEyes = merged.entries.filter(e => /Bionic Eye/i.test(e.name) && e.category === "bionic" && !e.isAeldari);
  assert.equal(bionicEyes.length, 1);
  assert.equal(bionicEyes[0].source, "pack");

  // Voidskin cybernetic and Voidskin Drukhari bioimplant BOTH exist separately
  const voidskins = merged.entries.filter(e => /Voidskin/i.test(e.name));
  assert.equal(voidskins.length, 2, "Both Voidskin cybernetic and Drukhari bioimplant coexist");

  // Stowed item appears first in catalog view and hides duplicate library row
  const actorItems = [
    {
      id: "own1",
      name: "Bionic Eye / Бионический Глаз",
      type: "implant",
      system: { category: "bionic", quality: "good" },
      flags: {}
    },
    {
      id: "inst1",
      name: "Bionic Arm (Standard) / Бионическая Рука (Стандарт)",
      type: "implant",
      system: { category: "bionic", quality: "common" },
      flags: { "warhammer-dbc": { installed: true, bodySide: "left" } }
    }
  ];

  const ocularView = buildSurgeonCatalogView({ actorItems, catalog: merged, systemId: "ocular", category: "all" });
  assert.equal(ocularView.items[0].source, "own", "Stowed ocular implant sorts first");
  assert.equal(
    ocularView.items.filter(i => /Bionic Eye/i.test(i.name) && !i.isAeldari).length,
    1,
    "Stowed Bionic Eye hides duplicate catalog row"
  );

  // Paired free body side picks right when left is occupied
  const armSys = SURGEON_SYSTEMS.find(s => s.id === "arms");
  assert.equal(pickFreeBodySide(actorItems, armSys), "right");

  // Creation payload sets quality override, installed flag, bodySide, and clears pack metadata
  const created = prepareImplantCreationData(
    { _id: "old", folder: "f1", name: "Bionic Arm (Standard)", type: "implant", system: { quality: "common" } },
    { qualityOverride: "best", side: "right", defaultInstalled: "рука" }
  );
  assert.equal(created._id, undefined);
  assert.equal(created.folder, undefined);
  assert.equal(created.system.quality, "best");
  assert.equal(created.system.installed, "рука");
  assert.equal(created.flags["warhammer-dbc"].installed, true);
  assert.equal(created.flags["warhammer-dbc"].bodySide, "right");
});

test("Surgeon Reliquary UI has zero native <select>, fixes 3D X-Ray bioscan, and references valid painted assets", () => {
  const hbs = fs.readFileSync(path.resolve("templates/apps/surgeon.hbs"), "utf8");
  const slotHbs = fs.readFileSync(path.resolve("templates/apps/surgeon-slot.hbs"), "utf8");
  const css = fs.readFileSync(path.resolve("styles/cog/cog-surgeon-reliquary.css"), "utf8");
  const entryCss = fs.readFileSync(path.resolve("styles/warhammer-dbc.css"), "utf8");
  const appSrc = fs.readFileSync(path.resolve("module/apps/surgeon.mjs"), "utf8");

  assert.doesNotMatch(hbs, /<select\b/i, "surgeon.hbs uses painted pill controls instead of native <select>");
  assert.doesNotMatch(slotHbs, /<select\b/i, "surgeon-slot.hbs uses painted catalog button instead of native <select>");
  assert.match(appSrc, /resolveHitScan/, "Surgeon passes actor 3D hit-scan bareSrc into buildBioscan");
  assert.match(appSrc, /scanSrc:\s*hitScan\?\.bareSrc/, "Surgeon forwards scanSrc to buildBioscan");
  assert.match(entryCss, /cog\/cog-surgeon-reliquary\.css/, "warhammer-dbc.css imports cog-surgeon-reliquary.css");
  assert.match(css, /\.wh-surgeon\s+\.bs-svg\s+\.bs-xray-holo[\s\S]*?mix-blend-mode:\s*screen/, "Surgeon applies screen blend mode to 3D X-Ray hologram");

  // Verify every painted .webp asset referenced in surgeon CSS and SURGEON_SYSTEMS exists on disk
  for (const m of css.matchAll(/url\("\.\.\/\.\.\/([^"]+\.webp)"\)/g)) {
    const abs = path.resolve(m[1]);
    assert.ok(fs.existsSync(abs), `Missing Surgeon painted asset: ${m[1]}`);
  }
  for (const sys of SURGEON_SYSTEMS) {
    const rel = sys.iconImg.replace(/^systems\/warhammer-dbc\//, "");
    assert.ok(fs.existsSync(path.resolve(rel)), `Missing Surgeon system icon: ${rel}`);
  }
});

test("Mechadendrite presets cover all 8 types, Servo-Harness x4, and 8-arm Spider rig (4 upper + 4 lower)", () => {
  assert.equal(MAX_MECHADENDRITES, 8);
  const cases = [
    ["Servo-Arm / Серво-Рука", "claw"],
    ["Servo-Talon / Серво-Коготь", "blade"],
    ["Ballistic Mechadendrite / Баллистический Мехадендрит", "ballistic"],
    ["Optical Mechadendrite / Оптический Мехадендрит", "optical"],
    ["Medicae Mechadendrite / Медицинский Мехадендрит", "medicae"],
    ["Plasma Cutter / Плазменный Резак", "plasma"],
    ["Technical Mechadendrite / Технический Мехадендрит", "utility"],
    ["Prehensile Dataspike / Цепкий Даташип", "dataspike"]
  ];
  for (const [name, expected] of cases) {
    assert.deepEqual(resolveMechadendritePresets([{ name }]), [expected], `${name} -> ${expected}`);
    assert.equal(resolveSingleMechadendritePreset({ name }), expected);
  }

  // Servo-Harness fans out 4 upper arms; explicit "spider" or 8 installed items fan out 8 spider arms (4 upper + 4 lower)
  assert.equal(resolveMechadendritePresets([{ name: "Servo-Harness / Серво-Обвязка" }]).length, 4);
  assert.equal(resolveMechadendritePresets([{ name: "Custom", mechPreset: "spider" }]).length, 8);

  const eightItems = cases.map(([name], i) => ({ id: `m${i}`, name, category: "mechadendrite" }));
  const scan8 = buildBioscan({ uid: "sp8", plates: false, implants: eightItems });
  assert.equal((scan8.svg.match(/data-mech-tier="upper"/g) || []).length, 4, "4 upper shoulder mechadendrites");
  assert.equal((scan8.svg.match(/data-mech-tier="lower"/g) || []).length, 4, "4 lower below-waist spider mechadendrites");
  assert.doesNotMatch(scan8.svg, /bs-mech-arm/, "legacy dashed worm arc removed");
});

test("Bioscan renders real 3D holographic limb replacements with soft cut-mask & tint vs organic bioimplant grafts", () => {
  for (const prof of ["male", "female", "astartes"]) {
    for (const kind of ["arm", "leg"]) {
      for (const side of ["l", "r"]) {
        const rel = `assets/cogitator/scans/augmetics/aug-${prof}-${kind}-${side}.webp`;
        assert.ok(fs.existsSync(path.resolve(rel)), `Missing 3D prosthetic asset: ${rel}`);
      }
    }
  }

  const scan = buildBioscan({
    uid: "cyb1",
    plates: false,
    implants: [
      { id: "1", name: "Bionic Arm / Бионическая Рука", category: "bionic", side: "left" },
      { id: "2", name: "Flesh-Crafted Arm / Биологическая Рука", category: "bioimplant", side: "right" },
      { id: "3", name: "Bionic Leg / Бионическая Нога", category: "archeotech", side: "right" },
      { id: "4", name: "Flesh-Crafted Leg / Биологическая Нога", category: "bioimplant", side: "left" },
      { id: "5", name: "Bionic Heart / Бионическое Сердце", category: "bionic" },
      { id: "6", name: "Bionic Lungs / Бионические Лёгкие", category: "bionic" },
      { id: "7", name: "Subskin Armour / Подкожная Броня", category: "cybernetic" },
      { id: "8", name: "Skeletal Petrifaction / Скелетное Укрепление", category: "cybernetic" },
      { id: "9", name: "Respirator Unit / Респиратор", category: "mechanicus" }
    ]
  });

  // Soft cut mask on organic hologram + feColorMatrix tint + real 3D prosthetic images + subtle graft seam
  assert.match(scan.svg, /mask="url\(#bs-cyb1-body-cut\)"/);
  assert.match(scan.svg, /<feColorMatrix type="matrix"/);
  assert.match(scan.svg, /data-aug-locus="arm:left"[^>]*data-limb-mode="mech"/);
  assert.match(scan.svg, /data-aug-locus="leg:right"[^>]*data-limb-mode="mech"/);
  assert.match(scan.svg, /class="bs-aug-limb-3d"[^>]*aug-male-arm-l\.webp/);
  assert.match(scan.svg, /class="bs-aug-limb-3d"[^>]*aug-male-leg-r\.webp/);
  assert.match(scan.svg, /class="bs-cyb-seam"/);

  // Right arm & left leg: organic bioimplant graft with glowing veins (no cut-out of those limbs)
  assert.match(scan.svg, /data-aug-locus="arm:right"[^>]*data-limb-mode="bio"/);
  assert.match(scan.svg, /data-aug-locus="leg:left"[^>]*data-limb-mode="bio"/);
  assert.match(scan.svg, /class="bs-bio-vein"/);

  // Fine holographic organs, subdermal hex grid, spine segments
  assert.match(scan.svg, /bs-aug-heart is-mech/);
  assert.match(scan.svg, /bs-aug-lungs is-mech/);
  assert.match(scan.svg, /bs-cyb-hex/);
  assert.match(scan.svg, /bs-cyb-vertebra/);

  // Astartes scan selects Astartes 3D prosthetic profile
  const astScan = buildBioscan({
    uid: "ast1",
    plates: false,
    scanSrc: "systems/warhammer-dbc/assets/cogitator/scans/scan-astartes-bare.webp",
    implants: [{ id: "1", name: "Bionic Leg / Бионическая Нога", category: "bionic", side: "right" }]
  });
  assert.match(astScan.svg, /aug-astartes-leg-r\.webp/);
});
