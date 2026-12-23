// tests/star-generator.test.mjs
// Тесты генератора звёзд и сингулярностей (Чёрных, Белых и Красных дыр):
// цветовые шаблоны, произвольный hex-цвет, шкала размеров 1–10, 2D/3D рендер и компоновка орбит.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import {
  STAR_CLASSES, SINGULARITY_STARS, EXOTIC_STARS,
  buildManualCelestialBody, generateSystem
} from "../module/constants/star-system.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_SIZE_TIERS,
  DEFAULT_STAR_SIZE_BY_CLASS, CLASS_DEFAULT_HEX,
  STAR_COLOR_PRESET_GROUPS, STAR_COLOR_PRESETS,
  normalizeStarHex, normalizeStarSize, effectiveStarSizeTier, starSizeLabel,
  deriveStarPaletteFromHex, resolveCustomStarCssFilter,
  resolveStarAppearance, rollRandomStar
} from "../module/constants/star-appearance.mjs";
import { resolvePlanet3DSpec } from "../module/apps/sector/planet-3d.mjs";
import {
  resolveSectorStarSpec, sectorBodyScreenRadius, collectSectorSystemOrbiters
} from "../module/apps/sector/sector-bodies-gl.mjs";
import { resolveSystemMood, collectBodies3D } from "../module/apps/sector/system3d/specs.mjs";
import { SKY_FS, BELT_VS, BELT_FS } from "../module/apps/sector/system3d/shaders.mjs";
import { layoutSystem } from "../module/apps/sector/system-layout.mjs";
import { systemLayerHTML, bodyDossierHTML } from "../module/apps/sector/system-render.mjs";
import { buildStarChart } from "../module/sheets/star-system/context-chart.mjs";
import {
  renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML
} from "../module/sheets/star-system/star-generator-dialog.mjs";
import { renderSystemEditorPanel } from "../module/apps/sector/system-editor.mjs";

function mockActor(id, name, bodies, extraSystem = {}) {
  const items = bodies.map(b => ({
    id: b._id,
    name: b.name,
    type: "celestialBody",
    img: b.img || "",
    system: b.system,
    flags: b.flags || {}
  }));
  items.get = bid => items.find(x => x.id === bid);
  return {
    id,
    name,
    type: "starSystem",
    system: {
      starConfig: "Одиночная",
      systemFeatures: [],
      inhabitants: [],
      systemZones: [],
      ...extraSystem
    },
    items
  };
}

test("Schema defaults, size tiers (1-10), default maps, and 18 color presets cover all 24 classes", () => {
  const cb = SYSTEM_DEFAULTS.Item.celestialBody;
  assert.equal(cb.starColorPreset, "");
  assert.equal(cb.starCustomColor, "");
  assert.equal(cb.starSize, 0);

  assert.equal(STAR_SIZE_MIN, 1);
  assert.equal(STAR_SIZE_MAX, 10);
  let prevScale = 0;
  let prevSector = 0;
  for (let t = STAR_SIZE_MIN; t <= STAR_SIZE_MAX; t++) {
    const tier = STAR_SIZE_TIERS[t];
    assert.ok(tier, `Missing STAR_SIZE_TIERS[${t}]`);
    assert.equal(tier.tier, t);
    assert.ok(tier.scale > prevScale, `Tier ${t} scale must increase monotonically`);
    assert.ok(tier.sectorScale > prevSector, `Tier ${t} sectorScale must increase monotonically`);
    assert.ok(tier.label && tier.holeLabel && tier.desc);
    prevScale = tier.scale;
    prevSector = tier.sectorScale;
  }

  for (const cls of Object.keys(STAR_CLASSES)) {
    const defTier = DEFAULT_STAR_SIZE_BY_CLASS[cls];
    assert.ok(defTier >= 1 && defTier <= 10, `Invalid default size for ${cls}: ${defTier}`);
    assert.match(CLASS_DEFAULT_HEX[cls] || "", /^#[0-9a-f]{6}$/, `Invalid default hex for ${cls}`);
  }

  assert.equal(STAR_COLOR_PRESET_GROUPS.length, 3);
  const presets = Object.values(STAR_COLOR_PRESETS);
  assert.equal(presets.length, 18);
  for (const p of presets) {
    assert.match(p.hex, /^#[0-9a-f]{6}$/);
    assert.equal(p.colA.length, 3);
    assert.equal(p.colB.length, 3);
    assert.equal(p.atmo.length, 3);
    assert.ok(STAR_COLOR_PRESET_GROUPS.some(g => g.key === p.group));
  }
});

test("Hex & size sanitizers handle edge cases cleanly", () => {
  assert.equal(normalizeStarHex("#ABC"), "#aabbcc");
  assert.equal(normalizeStarHex("  #00Ff88 "), "#00ff88");
  assert.equal(normalizeStarHex("ff1122"), "#ff1122");
  assert.equal(normalizeStarHex("not-a-color"), "");
  assert.equal(normalizeStarHex(""), "");

  assert.equal(normalizeStarSize(0), 0);
  assert.equal(normalizeStarSize("0"), 0);
  assert.equal(normalizeStarSize(""), 0);
  assert.equal(normalizeStarSize(-5), 0);
  assert.equal(normalizeStarSize(1), 1);
  assert.equal(normalizeStarSize(10), 10);
  assert.equal(normalizeStarSize(99), 10);
  assert.equal(normalizeStarSize(4.6), 5);
  assert.equal(normalizeStarSize(NaN), 0);

  assert.equal(effectiveStarSizeTier({ starClass: "yellowDwarf", starSize: 0 }), DEFAULT_STAR_SIZE_BY_CLASS.yellowDwarf);
  assert.equal(effectiveStarSizeTier({ starClass: "blackHole", starSize: 10 }), 10);
  assert.equal(starSizeLabel(10, "blackHole"), STAR_SIZE_TIERS[10].holeLabel);
  assert.equal(starSizeLabel(10, "yellowDwarf"), STAR_SIZE_TIERS[10].label);
});

test("resolveStarAppearance & deriveStarPaletteFromHex work for stars and Black/White/Red holes", () => {
  // Backward compatibility when Auto (starSize=0) and no custom color
  const defGreen = resolveStarAppearance({ starClass: "greenStar" });
  assert.equal(defGreen.hasCustomColor, false);
  assert.equal(defGreen.hasExplicitSize, false);
  assert.equal(defGreen.customCssFilter, null);
  assert.equal(defGreen.sizeTier, DEFAULT_STAR_SIZE_BY_CLASS.greenStar);

  // Custom hex overrides preset and computes valid RGB palette + CSS filter
  const custom = resolveStarAppearance({
    starClass: "yellowDwarf",
    starColorPreset: "emeraldWarp",
    starCustomColor: "#ff00cc",
    starSize: 9
  });
  assert.equal(custom.hasCustomColor, true);
  assert.equal(custom.hasExplicitSize, true);
  assert.equal(custom.hex, "#ff00cc");
  assert.equal(custom.sizeTier, 9);
  assert.ok(custom.customCssFilter && custom.customCssFilter.includes("hue-rotate("));

  const pal = deriveStarPaletteFromHex("#00e5ff", "yellowDwarf");
  assert.ok(pal.colA[2] > pal.colA[0], "Cyan palette colA must favor blue over red");

  // Singularities: blackHole, whiteHole, redHole all scale monotonically 1..10 & accept custom colors
  for (const hole of ["blackHole", "whiteHole", "redHole"]) {
    assert.ok(SINGULARITY_STARS.has(hole));
    const s1 = resolveStarAppearance({ starClass: hole, starCustomColor: "#30ffaa", starSize: 1 });
    const s5 = resolveStarAppearance({ starClass: hole, starCustomColor: "#30ffaa", starSize: 5 });
    const s10 = resolveStarAppearance({ starClass: hole, starCustomColor: "#30ffaa", starSize: 10 });

    assert.equal(s1.isSingularity, true);
    assert.equal(s1.sizeLabel, STAR_SIZE_TIERS[1].holeLabel);
    assert.equal(s10.sizeLabel, STAR_SIZE_TIERS[10].holeLabel);
    assert.equal(s5.hex, "#30ffaa");
    assert.ok(s1.radius3D < s5.radius3D && s5.radius3D < s10.radius3D, `${hole} radius3D must increase`);
    assert.ok(s1.diameter2D < s5.diameter2D && s5.diameter2D < s10.diameter2D, `${hole} diameter2D must increase`);
    assert.ok(s1.sectorScale < s5.sectorScale && s5.sectorScale < s10.sectorScale, `${hole} sectorScale must increase`);
    assert.ok(s1.clearanceR < s5.clearanceR && s5.clearanceR < s10.clearanceR, `${hole} clearanceR must increase`);
    assert.ok(s1.previewScale < s5.previewScale && s5.previewScale < s10.previewScale, `${hole} previewScale must increase`);
    const flt = resolveCustomStarCssFilter("#30ffaa", hole);
    assert.ok(flt && (flt.includes("hue-rotate(") || flt.includes("#30ffaa")));
  }
});

test("3D WebGL2 shaders, planet specs, system3d bodies, and sector screen radii honor custom colors & sizes 1-10", () => {
  const planet3dSrc = [
    "../module/apps/sector/planet-3d.mjs",
    "../module/apps/sector/webgl/planet-3d-shaders.mjs"
  ].map(rel => fs.readFileSync(new URL(rel, import.meta.url), "utf8")).join("\n");
  assert.ok(planet3dSrc.includes("uniform float uSizeScale"), "planet-3d.mjs shader must declare uSizeScale uniform");
  assert.ok(SKY_FS.includes("uStarScale"), "SKY_FS must declare uStarScale uniform");
  assert.ok(BELT_VS.includes("uStarScale"), "BELT_VS must declare uStarScale uniform");
  assert.ok(BELT_FS.includes("uStarCol"), "BELT_FS must declare uStarCol uniform");

  // Singularities retain kind 11 and variantIdx 0/1/2 while receiving custom colors and preview sizeScale
  const expectedVar = { blackHole: 0, whiteHole: 1, redHole: 2 };
  for (const [hole, vIdx] of Object.entries(expectedVar)) {
    const spSmall = resolvePlanet3DSpec({
      id: `${hole}-1`, bodyType: "star", starClass: hole, starCustomColor: "#00ff99", starSize: 1
    }, { asStar: true, previewSize: true });
    const spHuge = resolvePlanet3DSpec({
      id: `${hole}-10`, bodyType: "star", starClass: hole, starCustomColor: "#00ff99", starSize: 10
    }, { asStar: true, previewSize: true });

    assert.equal(spSmall.kind, 11);
    assert.equal(spSmall.variantIdx, vIdx);
    assert.equal(spHuge.kind, 11);
    assert.equal(spHuge.variantIdx, vIdx);
    assert.ok(spSmall.sizeScale < spHuge.sizeScale, `${hole} 3D preview sizeScale must grow from 1 to 10`);
    assert.ok(spHuge.atmo[1] > spHuge.atmo[0], `${hole} custom emerald atmo must apply`);

    // Sector-map star spec & screen radius
    const secSpec = resolveSectorStarSpec({ id: hole, starClass: hole, starCustomColor: "#00ff99", starSize: 10 });
    assert.equal(secSpec.kind, 11);
    assert.equal(secSpec.variantIdx, vIdx);
    const cam = { dist: 1200, cw: 2000 };
    const rSmall = sectorBodyScreenRadius({ id: `${hole}-s1`, starClass: hole, starSize: 1 }, cam);
    const rMid = sectorBodyScreenRadius({ id: `${hole}-s5`, starClass: hole, starSize: 5 }, cam);
    const rHuge = sectorBodyScreenRadius({ id: `${hole}-s10`, starClass: hole, starSize: 10 }, cam);
    assert.ok(rSmall < rMid && rMid < rHuge, `${hole} sector screen radius must scale from 1 to 5 to 10`);
  }

  // Prismatic star switches off rainbow cycle when user assigns an explicit color
  const prismDef = resolvePlanet3DSpec({ bodyType: "star", starClass: "prismaticStar" }, { asStar: true });
  const prismCustom = resolvePlanet3DSpec({ bodyType: "star", starClass: "prismaticStar", starCustomColor: "#ff44aa" }, { asStar: true });
  assert.equal(prismDef.variantIdx, 5);
  assert.equal(prismCustom.variantIdx, 0);

  // System3D collectBodies3D & resolveSystemMood
  const vis = { armRgb: [0.1, 0.2, 0.3], coreRgb: [0.5, 0.4, 0.3] };
  const makeSys = (starClass, starSize, starCustomColor = "#20ff90") => {
    const st = {
      _id: "st1", name: "Око Бездны",
      system: { bodyType: "star", starClass, starSize, starCustomColor, starColorPreset: "", starGroup: 0, scouted: true }
    };
    const pl = {
      _id: "pl1", name: "Осколок",
      system: { bodyType: "planet", zone: "innerCauldron", parentId: "st1", worldClass: "death", scouted: true }
    };
    const actor = mockActor("sys1", "Система", [st, pl]);
    const lay = layoutSystem(actor, true);
    const col = collectBodies3D({ time: 0, _systemSpecs: new Map(), _specCache: new Map() }, lay, true);
    const mood = resolveSystemMood(lay, vis);
    return { lay, col, mood };
  };

  for (const cls of ["yellowDwarf", "blackHole", "whiteHole", "redHole"]) {
    const a1 = makeSys(cls, 1);
    const a5 = makeSys(cls, 5);
    const a10 = makeSys(cls, 10);
    assert.ok(a1.col.mainStarRad < a5.col.mainStarRad && a5.col.mainStarRad < a10.col.mainStarRad,
      `${cls} mainStarRad must grow monotonically (got ${a1.col.mainStarRad}, ${a5.col.mainStarRad}, ${a10.col.mainStarRad})`);
    assert.ok(a10.lay.zoneR.innerCauldron[0] > a1.lay.zoneR.innerCauldron[0],
      `${cls} Size 10 must expand innerCauldron clearance vs Size 1`);
    // Custom emerald color propagates to mood
    assert.ok(a5.mood.moodB[1] > a5.mood.moodB[0], `${cls} custom green moodB must preserve green channel`);
  }

  // collectSectorSystemOrbiters propagates custom color & size
  const actorOrb = mockActor("sysOrb", "Орбитер", [{
    _id: "st1", name: "Нефритовая Дыра",
    system: { bodyType: "star", starClass: "redHole", starColorPreset: "emeraldWarp", starCustomColor: "", starSize: 9, scouted: true }
  }]);
  const orb = collectSectorSystemOrbiters({ id: "sysOrb", name: "Орбитер", actor: actorOrb }, { isGM: true });
  assert.equal(orb.stars.length, 1);
  assert.equal(orb.stars[0].starSize, 9);
  assert.equal(orb.stars[0].colHex, STAR_COLOR_PRESETS.emeraldWarp.hex);
});

test("buildManualCelestialBody, generateSystem, and rollRandomStar persist appearance fields", () => {
  const manualHole = buildManualCelestialBody({
    bodyType: "star",
    starClass: "whiteHole",
    starColorPreset: "voidAmethyst",
    starCustomColor: "#a044ff",
    starSize: 8
  });
  assert.equal(manualHole.system.starClass, "whiteHole");
  assert.equal(manualHole.system.starColorPreset, "voidAmethyst");
  assert.equal(manualHole.system.starCustomColor, "#a044ff");
  assert.equal(manualHole.system.starSize, 8);

  const gen = generateSystem({
    stars: 1,
    starClass: "redHole",
    starColorPreset: "hadexCrimson",
    starSize: 10,
    density: "sparse",
    inhabitants: ["uncharted"],
    anomalies: "none",
    encounters: "none",
    systemZones: "none"
  });
  const mainStar = gen.bodies.find(b => b.system.bodyType === "star");
  assert.ok(mainStar);
  assert.equal(mainStar.system.starClass, "redHole");
  assert.equal(mainStar.system.starColorPreset, "hadexCrimson");
  assert.equal(mainStar.system.starSize, 10);

  for (const category of ["all", "classic", "exotic", "hole"]) {
    for (let i = 0; i < 12; i++) {
      const r = rollRandomStar({ category, randomizeColor: true, randomizeSize: true });
      assert.ok(STAR_CLASSES[r.starClass], `Invalid rolled class: ${r.starClass}`);
      assert.ok(r.starSize >= 1 && r.starSize <= 10);
      if (category === "hole") assert.ok(SINGULARITY_STARS.has(r.starClass));
      if (category === "exotic") assert.ok(EXOTIC_STARS.has(r.starClass) && !SINGULARITY_STARS.has(r.starClass));
      if (category === "classic") assert.ok(!EXOTIC_STARS.has(r.starClass) && !SINGULARITY_STARS.has(r.starClass));
    }
  }
});

test("2D system render, dossier, star chart, and editor HTML display custom color/size and preserve defaults", () => {
  // Default greenStar preserves legacy STAR_FILTER hue-rotate(92deg)
  const defActor = mockActor("defG", "Изумруд", [{
    _id: "stG", name: "Изумруд",
    system: { bodyType: "star", starClass: "greenStar", starGroup: 0, scouted: true }
  }]);
  const defOut = systemLayerHTML(defActor, { isGM: true });
  const defHtml = typeof defOut === "string" ? defOut : (defOut?.html || "");
  assert.ok(defHtml.includes("hue-rotate(92deg)"), "Default greenStar must keep legacy hue-rotate(92deg)");

  // Custom redHole Size 10 displays custom size & generator button in dossier & editor
  const custStar = {
    _id: "stR", name: "Пасть Гадекса",
    system: {
      bodyType: "star",
      starClass: "redHole",
      starColorPreset: "",
      starCustomColor: "#18e6b8",
      starSize: 10,
      starGroup: 0,
      scouted: true
    }
  };
  const custActor = mockActor("custR", "Гадекс-X", [custStar]);
  const layOut = systemLayerHTML(custActor, { isGM: true });
  const layHtml = typeof layOut === "string" ? layOut : (layOut?.html || "");
  assert.ok(layHtml.includes("#18e6b8"), "2D system layer must reflect custom hex");

  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  try {
    const dosHtml = bodyDossierHTML(custActor.items[0], { isGM: true, actor: custActor, ships: [], sectorName: "Сектор" });
    assert.ok(dosHtml.includes("10/10"), "Star dossier must show size tier 10/10");
    assert.ok(dosHtml.includes("sys-star-gen"), "Star dossier must provide GM star generator button");

    const edHtml = renderSystemEditorPanel(custActor, custActor.items[0]);
    assert.ok(edHtml.includes('data-body-f="starSize"'), "System editor panel must include starSize slider");
    assert.ok(edHtml.includes('data-body-f="starColorPreset"'), "System editor panel must include color preset select");
    assert.ok(edHtml.includes('data-body-f="starCustomColor"'), "System editor panel must include custom color picker");
    assert.ok(edHtml.includes('data-act="sys-star-gen"'), "System editor panel must include 3D Star Generator button");
  } finally {
    globalThis.game = prevGame;
  }

  const chart = buildStarChart([{
    id: "stR", name: "Пасть Гадекса", starClass: "redHole",
    starColorPreset: "", starCustomColor: "#18e6b8", starSize: 10, color: "#18e6b8"
  }], [], "custR");
  assert.ok(chart.stars.length === 1);
  assert.equal(chart.stars[0].sizeTier, 10);
  assert.ok(chart.stars[0].sz > 95, `Size 10 singularity must scale up in star chart (got ${chart.stars[0].sz})`);
  assert.equal(chart.stars[0].color, "#18e6b8");

  const clsOpts = renderStarClassOptionsHTML("redHole");
  assert.ok(clsOpts.includes('value="blackHole"'));
  assert.ok(clsOpts.includes('value="whiteHole"'));
  assert.ok(clsOpts.includes('value="redHole" selected'));

  const preOpts = renderStarColorPresetOptionsHTML("emeraldWarp");
  assert.ok(preOpts.includes('value="emeraldWarp" selected'));
});
