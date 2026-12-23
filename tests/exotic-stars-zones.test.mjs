// tests/exotic-stars-zones.test.mjs
// Регрессионные тесты для экзотических звёзд, Белых/Красных Дыр (Аномалия Гадекса)
// и крупных внутренних пространственных зон систем (радиационные пояса, туманности, пыль, варп-марево).

import test from "node:test";
import assert from "node:assert/strict";

import {
  STAR_CLASSES, SINGULARITY_STARS, EXOTIC_STARS, STAR_PROFILES,
  HADEX_DERELICTS, generateSystem, generateHadexEjecta, completeSystemPlan
} from "../module/constants/star-system.mjs";
import {
  SYSTEM_ZONE_KINDS, SYSTEM_ZONE_SHAPES, SYSTEM_ZONE_INTENSITIES,
  normalizeSystemZone, normalizeSystemZones, visibleSystemZones,
  resolveZoneColors, systemZoneAnchor, pointInSystemZone,
  systemZoneSvgPath, generateSystemZones
} from "../module/constants/system-zones.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";
import { STAR_COLOR as SECTOR_STAR_COLOR } from "../module/apps/sector/state-storage.mjs";
import { STAR_COLOR as SHEET_STAR_COLOR } from "../module/sheets/star-system/context-orbit.mjs";
import {
  STAR_TINT, STAR_SIZE, STAR_TEX, STAR_ANIM, STAR_FILTER
} from "../module/apps/sector/system-look.mjs";
import { STAR_ANIM_ART, STAR_SCALE } from "../module/apps/sector/map-backdrop.mjs";
import { resolvePlanet3DSpec } from "../module/apps/sector/planet-3d.mjs";
import { resolveSectorStarSpec } from "../module/apps/sector/sector-bodies-gl.mjs";
import { resolveSystemMood } from "../module/apps/sector/system3d/specs.mjs";
import { ZONE_VS, ZONE_FS, BODY_FS, SKY_FS } from "../module/apps/sector/system3d/shaders.mjs";
import { buildBeltBuffer } from "../module/apps/sector/system3d/scene-gl.mjs";
import { layoutSystem } from "../module/apps/sector/system-layout.mjs";
import {
  systemLayerHTML, bodyDossierHTML, systemZoneDossierHTML
} from "../module/apps/sector/system-render.mjs";
import { buildStarChart } from "../module/sheets/star-system/context-chart.mjs";
import { resolveCelestialBodyIcon, STAR_ICON_SLOTS } from "../module/helpers/hud-icons.mjs";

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

test("All 24 star classes have full parity across colors, sprites, filters, scales, 3D specs, moods, and icons", () => {
  const keys = Object.keys(STAR_CLASSES);
  assert.equal(keys.length, 24, "Expected 16 base + 8 new exotic star/singularity classes");
  assert.equal(STAR_ICON_SLOTS.length, 23, "STAR_ICON_SLOTS contract must remain 23");

  for (const sc of keys) {
    assert.ok(SECTOR_STAR_COLOR[sc], `Missing state-storage STAR_COLOR.${sc}`);
    assert.ok(SHEET_STAR_COLOR[sc], `Missing context-orbit STAR_COLOR.${sc}`);
    assert.ok(STAR_TINT[sc], `Missing STAR_TINT.${sc}`);
    assert.ok(Number(STAR_SIZE[sc]) >= 50, `Missing/invalid STAR_SIZE.${sc}`);
    assert.ok(STAR_TEX[sc], `Missing STAR_TEX.${sc}`);
    assert.ok(STAR_ANIM[sc], `Missing STAR_ANIM.${sc}`);
    assert.ok(typeof STAR_FILTER[sc] === "string", `Missing STAR_FILTER.${sc}`);
    assert.ok(STAR_ANIM_ART[sc], `Missing STAR_ANIM_ART.${sc}`);
    assert.ok(Number(STAR_SCALE[sc]) > 0.5, `Missing STAR_SCALE.${sc}`);

    const spec = resolvePlanet3DSpec({ id: `st-${sc}`, name: STAR_CLASSES[sc], bodyType: "star", starClass: sc }, { asStar: true });
    assert.ok(spec.kind === 10 || spec.kind === 11, `Bad 3D kind for ${sc}: ${spec.kind}`);

    const icon = resolveCelestialBodyIcon({ type: "celestialBody", name: STAR_CLASSES[sc], system: { bodyType: "star", starClass: sc } });
    assert.ok(icon.endsWith(".webp"), `Invalid HUD icon for ${sc}: ${icon}`);
  }

  for (const exo of EXOTIC_STARS) {
    assert.ok(STAR_CLASSES[exo], `EXOTIC_STARS key missing in STAR_CLASSES: ${exo}`);
    assert.ok(STAR_PROFILES[exo]?.summary && STAR_PROFILES[exo]?.rules, `Missing STAR_PROFILES.${exo}`);
  }
  for (const sing of SINGULARITY_STARS) {
    const spec = resolvePlanet3DSpec({ id: sing, bodyType: "star", starClass: sing }, { asStar: true });
    assert.equal(spec.kind, 11, `${sing} must use singularity shader kind 11`);
  }
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "blackHole" }, { asStar: true }).variantIdx, 0);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "whiteHole" }, { asStar: true }).variantIdx, 1);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "redHole" }, { asStar: true }).variantIdx, 2);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "greenStar" }, { asStar: true }).variantIdx, 1);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "darkStar" }, { asStar: true }).variantIdx, 3);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "magnetar" }, { asStar: true }).variantIdx, 4);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "prismaticStar" }, { asStar: true }).variantIdx, 5);
  assert.equal(resolvePlanet3DSpec({ bodyType: "star", starClass: "wolfRayet" }, { asStar: true }).variantIdx, 6);

  // Sector-level star specs also preserve singularity variants
  assert.equal(resolveSectorStarSpec({ id: "wh1", name: "Светосток", starClass: "whiteHole" }).variantIdx, 1);
  assert.equal(resolveSectorStarSpec({ id: "rh1", name: "Гадекс", starClass: "redHole" }).variantIdx, 2);

  // System mood distinguishes Black Hole (1), White Hole (2), Red Hole (3), and Green Star (0, emerald)
  const vis = { armRgb: [0.1, 0.2, 0.3], coreRgb: [0.5, 0.4, 0.3] };
  assert.equal(resolveSystemMood({ groups: [{ stars: [{ system: { starClass: "blackHole" } }] }] }, vis).isBH, 1);
  assert.equal(resolveSystemMood({ groups: [{ stars: [{ system: { starClass: "whiteHole" } }] }] }, vis).isBH, 2);
  assert.equal(resolveSystemMood({ groups: [{ stars: [{ system: { starClass: "redHole" } }] }] }, vis).isBH, 3);
  const greenMood = resolveSystemMood({ groups: [{ stars: [{ system: { starClass: "greenStar" } }] }] }, vis);
  assert.ok(greenMood.moodB[1] > greenMood.moodB[0] && greenMood.moodB[1] > greenMood.moodB[2], "Green star mood must be emerald");
});

test("Red Hole (Hadex Anomaly) and White Hole generate thematic features, derelicts, sparks, and spatial zones", () => {
  assert.ok(Array.isArray(SYSTEM_DEFAULTS.Actor.starSystem.systemZones), "Actor.starSystem.systemZones default array required");
  assert.ok(HADEX_DERELICTS.length >= 5);
  const ej = generateHadexEjecta({ index: 0, parentId: "st1" });
  assert.equal(ej.system.bodyType, "derelict");
  assert.ok(ej.system.gmNotes.includes("Красной Дыры"));

  const redSys = generateSystem({
    stars: 1,
    starClass: "redHole",
    density: "normal",
    inhabitants: ["uncharted"],
    anomalies: "auto",
    encounters: "auto",
    systemZones: "auto"
  });
  assert.ok(redSys.features.includes("warpTurbulence"));
  assert.ok(redSys.features.includes("stellarAnomaly"));
  assert.ok(redSys.features.includes("illOmened"));
  assert.ok(redSys.bodies.some(b => b.system.bodyType === "derelict" && /Красной Дыры/.test(b.system.gmNotes || "")), "Red Hole must spew Hadex derelicts");
  assert.ok(redSys.systemZones.some(z => z.kind === "warpMiasma"), "Red Hole must generate crimson warpMiasma zone");

  // Strict bodyCount preservation when encounters/anomalies are disabled
  const exactRed = generateSystem({
    stars: 1,
    starClass: "redHole",
    bodyCount: 4,
    inhabitants: ["uninhabited"],
    anomalies: "none",
    encounters: "none",
    systemZones: "none"
  });
  const nonStarTop = exactRed.bodies.filter(b => b.system.bodyType !== "star" && b.system.bodyType !== "moon");
  assert.equal(nonStarTop.length, 4);
  assert.equal(exactRed.systemZones.length, 0);

  const whiteSys = generateSystem({
    stars: 1,
    starClass: "whiteHole",
    inhabitants: ["uncharted"],
    anomalies: "none",
    encounters: "none",
    systemZones: "auto"
  });
  assert.ok(whiteSys.features.includes("gravityTides"));
  assert.ok(whiteSys.systemZones.some(z => z.kind === "radiationZone" && z.shape === "belt"), "White Hole must generate inner radiation belt");

  const plan = completeSystemPlan({ starClass: "greenStar", starId: "s0", inhabitants: ["uninhabited"] });
  assert.ok(Array.isArray(plan.systemZones) && plan.systemZones.length >= 1, "completeSystemPlan must pass through systemZones");

  // Red Hole belt buffer emits outward-ejected glowing sparks (w < -50)
  const actorRed = mockActor("rh-actor", "Гадекс-Прим", redSys.bodies, { systemZones: redSys.systemZones });
  const layRed = layoutSystem(actorRed, true);
  layRed.actorId = actorRed.id;
  const beltBuf = buildBeltBuffer(layRed);
  let ejectaCount = 0;
  for (let i = 0; i < beltBuf.count; i++) {
    if (beltBuf.arr[i * 7 + 3] < -50) ejectaCount++;
  }
  assert.equal(ejectaCount, 220, "Red Hole 3D belt buffer should include 220 outward-ejected debris sparks");
});

test("System zones geometry, hit-testing, fog-of-war, SVG paths, 2D view, RT chart, and dossiers work cleanly", () => {
  assert.equal(Object.keys(SYSTEM_ZONE_KINDS).length, 5);
  assert.equal(Object.keys(SYSTEM_ZONE_SHAPES).length, 3);
  assert.equal(Object.keys(SYSTEM_ZONE_INTENSITIES).length, 3);

  const zCloud = normalizeSystemZone({
    id: "zc1", name: "Пылевой Шлейф", kind: "dustCloud", shape: "cloud",
    x: 200, z: -150, rx: 140, rz: 90, rot: 0, intensity: 2, density: 0.7
  });
  assert.equal(pointInSystemZone(zCloud, 200, -150), true);
  assert.equal(pointInSystemZone(zCloud, 290, -150), true);
  assert.equal(pointInSystemZone(zCloud, -200, 200), false);
  assert.ok(systemZoneSvgPath(zCloud, 500, 500, 1, 1).startsWith("M "));

  const zBelt = normalizeSystemZone({
    id: "zb1", name: "Радиационный пояс", kind: "radiationZone", shape: "belt",
    rIn: 140, rOut: 260, intensity: 3, hidden: true
  });
  assert.equal(pointInSystemZone(zBelt, 0, 0), false, "Center star is inside belt hole");
  assert.equal(pointInSystemZone(zBelt, 200, 0), true);
  assert.equal(pointInSystemZone(zBelt, 350, 0), false);
  assert.ok(systemZoneSvgPath(zBelt, 500, 500, 1, 1).includes(" A "));

  // Arc wrapping cleanly across 360 -> 0 boundary
  const zArc = normalizeSystemZone({
    id: "za1", name: "Багряный рукав", kind: "warpMiasma", shape: "arc",
    rIn: 160, rOut: 320, aStart: 320, aEnd: 40, intensity: 3
  });
  assert.equal(pointInSystemZone(zArc, 240, 0), true, "Angle 0° is inside 320°..40° wrap arc");
  assert.equal(pointInSystemZone(zArc, -240, 0), false, "Angle 180° is outside 320°..40° wrap arc");
  const anc = systemZoneAnchor(zArc);
  assert.ok(Math.hypot(anc.x, anc.z) >= 230 && Math.hypot(anc.x, anc.z) <= 250);
  const cols = resolveZoneColors(zArc);
  assert.equal(cols.colA.length, 3);
  assert.ok(cols.primaryHex.startsWith("#"));

  // Fog-of-war visibility filtering
  const norm = normalizeSystemZones([zCloud, zBelt, zArc]);
  assert.equal(visibleSystemZones(norm, true).length, 3);
  assert.equal(visibleSystemZones(norm, false).length, 2);

  // 2D Classic render + Dossier HTML + RT Star Chart
  const starId = "st-green";
  const actor = mockActor("sys-z", "Изумрудный Предел", [
    { _id: starId, name: "Виридис", system: { bodyType: "star", starClass: "greenStar", starGroup: 0, scouted: true } },
    { _id: "pl-1", name: "Виридис II", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, scouted: true } }
  ], { systemZones: norm });

  const gmLayer = systemLayerHTML(actor, { isGM: true, selZone: "za1" });
  assert.ok(gmLayer.html.includes('data-syszone="zc1"'));
  assert.ok(gmLayer.html.includes('data-syszone="zb1"'));
  assert.ok(gmLayer.html.includes('data-syszone="za1"'));
  assert.ok(gmLayer.html.includes("hue-rotate(92deg)"), "2D sun sprite should apply greenStar STAR_FILTER");

  const playerLayer = systemLayerHTML(actor, { isGM: false });
  assert.ok(playerLayer.html.includes('data-syszone="zc1"'));
  assert.ok(!playerLayer.html.includes('data-syszone="zb1"'), "Hidden systemZone must not leak to players");

  const starDossier = bodyDossierHTML(actor.items.get(starId), { isGM: true, actor });
  assert.ok(starDossier.includes("Астрофизический профиль"));
  assert.ok(starDossier.includes(STAR_PROFILES.greenStar.tag));

  const zDossier = systemZoneDossierHTML(zArc, { isGM: true, actor });
  assert.ok(zDossier.includes("Багряный рукав"));
  assert.ok(zDossier.includes("Варп-марево"));

  const chart = buildStarChart(
    [{ id: starId, name: "Виридис", classLabel: STAR_CLASSES.greenStar, starClass: "greenStar", color: SHEET_STAR_COLOR.greenStar }],
    [],
    "sys-z-g0",
    norm
  );
  assert.equal(chart.zones.length, 3);
  assert.ok(chart.stars[0].filter.includes("hue-rotate(92deg)"));

  // Generator helper respects mode
  const manyZones = generateSystemZones({ starClass: "wolfRayet", mode: "many", density: "rich" });
  assert.ok(manyZones.length >= 3);
  assert.equal(generateSystemZones({ starClass: "redHole", mode: "none" }).length, 0);

  // Shader sanity checks (GLSL ES 3.00 headers and required uniforms present)
  assert.ok(ZONE_VS.includes("#version 300 es") && ZONE_FS.includes("#version 300 es"));
  assert.ok(ZONE_FS.includes("uZoneKind") && ZONE_FS.includes("uShape") && ZONE_FS.includes("uStarXZ"));
  assert.ok(SKY_FS.includes("isRedHole") && BODY_FS.includes("uVariant == 2") && BODY_FS.includes("uVariant == 6"));
});
