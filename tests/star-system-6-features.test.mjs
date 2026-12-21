// tests/star-system-6-features.test.mjs
// Комплексные юнит-тесты всех 6 расширений звёздных систем и 3D-оррерия:
//   1. Тесные взаимодействующие двойные звёзды (аккреционный поток / шторм)
//   2. Внутрисистемные Варп-разломы (3 уровня + webway-warp-rift.glb)
//   3. Планетоиды (карликовые миры с уменьшенным 3D/2D размером)
//   4. Расколотые миры (класс "shattered" + независимый чекбокс system.shattered)
//   5. Бесзвёздные системы (удаление последней звезды, настроение пустоты, карта сектора)
//   6. Массовые Поля битвы / Кладбища флотов (7 процедурных .glb + % доли фракций + детерминированный сид)

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  BODY_TYPES, BODY_SIZES, STAR_CONFIGS, WORLD_CLASSES, buildManualCelestialBody
} from "../module/constants/star-system.mjs";
import {
  BINARY_INTERACTION_MODES, BINARY_INTERACTION_PROFILES,
  WARP_RIFT_TIERS, WARP_RIFT_PALETTES, resolveRiftPalette,
  normalizeRiftPath, resampleRiftPath, sampleRiftSpline, measureRiftPath,
  WRECK_FACTIONS, WRECK_FACTION_ORDER,
  GRAVEYARD_SHAPES, GRAVEYARD_PRESETS, SHATTERED_SHARDS_GLB_REL,
  resolveWreckGlbUrl, resolveShatteredShardsGlbUrl, defaultGraveyardConfig, normalizeGraveyardConfig,
  generateGraveyardInstances, formatGraveyardMixSummary
} from "../module/constants/star-system-extended.mjs";
import { parseGlb } from "../module/apps/sector/glb-mesh-gl.mjs";
import { SPHERICAL_BODY_TYPES } from "../module/apps/sector/sector-models.mjs";
import { CX, CY, ORBITING, bodySize } from "../module/apps/sector/system-look.mjs";
import { layoutSystem } from "../module/apps/sector/system-layout.mjs";
import { resolvePlanet3DSpec } from "../module/apps/sector/planet-3d.mjs";
import {
  resolveSystemMood, resolveDiverseBodySpec, collectBodies3D, rebuildSystemSpecs
} from "../module/apps/sector/system3d/specs.mjs";
import { buildBeltBuffer } from "../module/apps/sector/system3d/scene-gl.mjs";
import {
  SKY_FS, BELT_VS, BELT_FS, BINARY_STREAM_VS, BINARY_STREAM_FS
} from "../module/apps/sector/system3d/shaders-env.mjs";
import {
  buildRiftRibbonGeometry, RIFT_RIBBON_VS, RIFT_RIBBON_FS
} from "../module/apps/sector/system3d/rift-ribbon.mjs";
import { BODY_FS } from "../module/apps/sector/system3d/shaders.mjs";
import { PLANET_FS } from "../module/apps/sector/webgl/planet-3d-shaders.mjs";
import {
  collectSectorSystemOrbiters, resolveSectorStarSpec
} from "../module/apps/sector/webgl/sector-body-specs.mjs";
import { SYS_TOOLS, SYS_TOOL_HOTKEYS } from "../module/apps/sector/system-editor/tools.mjs";

const ROOT = path.resolve(process.cwd());

function makeMockActor(id, items, sysPatch = {}) {
  const arr = items.map(it => ({ ...it, type: "celestialBody" }));
  return {
    id,
    name: `Тест-система ${id}`,
    type: "starSystem",
    system: {
      starConfig: STAR_CONFIGS.single,
      binaryInteraction: "none",
      systemFeatures: [],
      systemZones: [],
      ...sysPatch
    },
    items: Object.assign(arr, {
      contents: arr,
      get: k => arr.find(x => x.id === k) || null
    })
  };
}

function makeMockS3D(time = 10) {
  return {
    time,
    _systemSpecs: new Map(),
    _specCache: new Map()
  };
}

const DEFAULT_VIS = {
  armRgb: [0.12, 0.24, 0.42],
  coreRgb: [0.58, 0.42, 0.24],
  bgRgb: [0.02, 0.03, 0.06]
};

describe("Star System 6 Upgrades — 3D Assets & Geometry Integrity", () => {
  it("all 7 textured faction shipwreck .glb assets + hulk + shattered-shards.glb exist and parse cleanly via parseGlb()", () => {
    for (const fk of WRECK_FACTION_ORDER) {
      const rel = WRECK_FACTIONS[fk].glbRel.replace(/^systems\/warhammer-dbc\//, "");
      const abs = path.join(ROOT, rel);
      assert.ok(fs.existsSync(abs), `Missing wreck GLB for ${fk}: ${abs}`);
      const buf = fs.readFileSync(abs);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const parsed = parseGlb(ab);
      assert.ok(parsed && Array.isArray(parsed.primitives) && parsed.primitives.length >= 1,
        `parseGlb failed or empty primitives for ${fk}`);
      let totalVerts = 0;
      let hasTex = false;
      let hasNormal = false;
      for (const prim of parsed.primitives) {
        assert.ok(prim.positions && prim.positions.length >= 9, `Invalid positions in ${fk}`);
        totalVerts += prim.positions.length / 3;
        if (prim.material?.baseTex?.bytes?.length > 1000) hasTex = true;
        if (prim.material?.normalTex?.bytes?.length > 1000) hasNormal = true;
      }
      assert.ok(totalVerts >= 200, `Too few vertices in ${fk}: ${totalVerts}`);
      if (fk !== "hulk") {
        assert.ok(hasTex, `Expected baked PBR texture in ${fk}`);
        assert.ok(buf.length >= 50_000, `Expected detailed textured GLB (>=50KB) for ${fk}, got ${buf.length}`);
      }
      if (["aeldari", "drukhari", "ork", "necron", "tyranid"].includes(fk)) {
        assert.ok(hasNormal, `Expected high-to-low baked Normal Map in ${fk}`);
      }
    }
    const shardsRel = SHATTERED_SHARDS_GLB_REL.replace(/^systems\/warhammer-dbc\//, "");
    const shardsAbs = path.join(ROOT, shardsRel);
    assert.ok(fs.existsSync(shardsAbs), `Missing shattered-shards.glb: ${shardsAbs}`);
    const sBuf = fs.readFileSync(shardsAbs);
    const sParsed = parseGlb(sBuf.buffer.slice(sBuf.byteOffset, sBuf.byteOffset + sBuf.byteLength));
    assert.ok(sParsed?.primitives?.length >= 1, "shattered-shards.glb failed parseGlb");
    assert.ok(sParsed.primitives[0]?.material?.normalTex?.bytes?.length > 1000, "shattered-shards.glb missing baked Normal Map");
    assert.ok(resolveShatteredShardsGlbUrl().includes("shattered-shards.glb"));
  });

  it("all 14 upgraded AAA orbital structure/gate/derelict/asteroid .glb models parse cleanly with baked PBR & Normal maps", () => {
    const MODELS = [
      "derelict-cruiser.glb", "derelict-hulk.glb", "derelict-xenos.glb", "derelict-fort.glb",
      "station-ring-port.glb", "station-ramilies.glb", "station-mechanicus.glb", "station-chaos.glb", "station-xenos.glb",
      "gate-webway.glb", "gate-necron.glb", "gate-archeotech.glb", "gate-chaos.glb",
      "field-asteroids.glb"
    ];
    for (const file of MODELS) {
      const abs = path.join(ROOT, "assets", "sector", "models", file);
      assert.ok(fs.existsSync(abs), `Missing upgraded orbital GLB: ${abs}`);
      const buf = fs.readFileSync(abs);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const parsed = parseGlb(ab);
      assert.ok(parsed && Array.isArray(parsed.primitives) && parsed.primitives.length >= 1,
        `parseGlb failed for ${file}`);
      let totalVerts = 0;
      let hasTex = false;
      let hasNormal = false;
      for (const prim of parsed.primitives) {
        assert.ok(prim.positions && prim.positions.length >= 9, `Invalid positions in ${file}`);
        assert.ok(prim.normals && prim.normals.length === prim.positions.length, `Missing normals in ${file}`);
        totalVerts += prim.positions.length / 3;
        if (prim.material?.baseTex?.bytes?.length > 1000) hasTex = true;
        if (prim.material?.normalTex?.bytes?.length > 1000) hasNormal = true;
      }
      assert.ok(totalVerts >= 500, `Too few vertices in ${file}: ${totalVerts}`);
      assert.ok(hasTex, `Missing baked PBR albedo texture in ${file}`);
      assert.ok(hasNormal, `Missing baked high-to-low Normal Map in ${file}`);
      assert.ok(buf.length >= 80_000, `Expected high-detail baked GLB (>=80KB) for ${file}, got ${buf.length}`);
    }
  });
});

describe("Feature 1: Interacting / Merging Binary Stars", () => {
  it("collectBodies3D extracts binaryPair (donor >= acceptor) and tightens contactStorm orbit", () => {
    const sA = buildManualCelestialBody({ bodyType: "star", starClass: "redGiant", starGroup: 0, name: "Альтаир А" });
    const sB = buildManualCelestialBody({ bodyType: "star", starClass: "whiteStar", starGroup: 0, name: "Альтаир Б" });
    sA.id = sA._id; sB.id = sB._id;

    const actorNone = makeMockActor("bin-none", [sA, sB], { binaryInteraction: "none" });
    const layNone = layoutSystem(actorNone, true); layNone.actor = actorNone; layNone.actorId = actorNone.id;
    const s3dNone = makeMockS3D(12); rebuildSystemSpecs(s3dNone, layNone);
    const resNone = collectBodies3D(s3dNone, layNone, true);
    assert.equal(resNone.binaryPair, null);

    const actorStream = makeMockActor("bin-stream", [sA, sB], { binaryInteraction: "accretionStream" });
    const layStream = layoutSystem(actorStream, true); layStream.actor = actorStream; layStream.actorId = actorStream.id;
    const s3dStream = makeMockS3D(12); rebuildSystemSpecs(s3dStream, layStream);
    const resStream = collectBodies3D(s3dStream, layStream, true);
    assert.ok(resStream.binaryPair, "binaryPair should exist for accretionStream");
    assert.equal(resStream.binaryPair.mode, "accretionStream");
    assert.ok(resStream.binaryPair.starA.r >= resStream.binaryPair.starB.r, "starA must be the larger donor star");

    const actorStorm = makeMockActor("bin-storm", [sA, sB], { binaryInteraction: "contactStorm" });
    const layStorm = layoutSystem(actorStorm, true); layStorm.actor = actorStorm; layStorm.actorId = actorStorm.id;
    const s3dStorm = makeMockS3D(12); rebuildSystemSpecs(s3dStorm, layStorm);
    const resStorm = collectBodies3D(s3dStorm, layStorm, true);
    assert.equal(resStorm.binaryPair?.mode, "contactStorm");
    const distStream = Math.hypot(
      resStream.binaryPair.starA.pos[0] - resStream.binaryPair.starB.pos[0],
      resStream.binaryPair.starA.pos[2] - resStream.binaryPair.starB.pos[2]
    );
    const distStorm = Math.hypot(
      resStorm.binaryPair.starA.pos[0] - resStorm.binaryPair.starB.pos[0],
      resStorm.binaryPair.starA.pos[2] - resStorm.binaryPair.starB.pos[2]
    );
    assert.ok(distStorm < distStream, `contactStorm (${distStorm}) must be tighter than accretionStream (${distStream})`);

    // Belt buffer emits vKind = 3.0 plasma sparks (w < -150)
    const beltNone = buildBeltBuffer(layNone);
    const beltStorm = buildBeltBuffer(layStorm);
    let plasmaNone = 0, plasmaStorm = 0;
    for (let i = 3; i < beltNone.arr.length; i += 7) if (beltNone.arr[i] < -150) plasmaNone++;
    for (let i = 3; i < beltStorm.arr.length; i += 7) if (beltStorm.arr[i] < -150) plasmaStorm++;
    assert.equal(plasmaNone, 0);
    assert.ok(plasmaStorm >= 150, `Expected >=150 plasma stream sparks, got ${plasmaStorm}`);
  });

  it("GLSL binary stream shaders & metadata define all expected uniforms and profiles", () => {
    assert.ok(BINARY_INTERACTION_MODES.accretionStream && BINARY_INTERACTION_MODES.contactStorm);
    assert.ok(BINARY_INTERACTION_PROFILES.accretionStream.rules && BINARY_INTERACTION_PROFILES.contactStorm.rules);
    for (const u of ["uViewProj", "uMidXZ", "uHalfExtent", "uYOff"]) {
      assert.ok(BINARY_STREAM_VS.includes(u), `BINARY_STREAM_VS missing ${u}`);
    }
    for (const u of ["uStarAXZ", "uStarBXZ", "uRadA", "uRadB", "uColA", "uColB", "uTime", "uMode"]) {
      assert.ok(BINARY_STREAM_FS.includes(u), `BINARY_STREAM_FS missing ${u}`);
    }
    assert.ok(BELT_VS.includes("vKind = 3.0") && BELT_FS.includes("vKind > 2.5"));
  });
});

describe("Feature 2: In-System Warp Rifts", () => {
  it("builds warpRift body with tier scaling, Cicatrix kind 17 volumetric shader (no clashing ground pylon), and dossier 3D hero", () => {
    assert.ok(BODY_TYPES.warpRift);
    assert.ok(WARP_RIFT_TIERS[1] && WARP_RIFT_TIERS[2] && WARP_RIFT_TIERS[3]);
    const rift = buildManualCelestialBody({
      bodyType: "warpRift",
      name: "Шрам Кадии",
      riftTier: 3,
      orbitPos: [CX, CY]
    });
    rift.id = rift._id;
    assert.equal(rift.system.bodyType, "warpRift");
    assert.equal(rift.system.riftTier, 3);
    assert.deepEqual(rift.system.orbitPos, [CX, CY]);

    const spec = resolveDiverseBodySpec(rift, 0, 1);
    assert.equal(spec.kind, 17);
    assert.equal(spec.variantIdx, 3);
    assert.ok(!spec.customGlbUrl, "In-system warpRift must use volumetric shader instead of ground-standing webway rock pylon");
    assert.ok(BODY_FS.includes("uKind == 17"));
    assert.ok(PLANET_FS.includes("uKind == 17"));
    const dSpec = resolvePlanet3DSpec({ id: rift.id, name: rift.name, bodyType: "warpRift", riftTier: 3 });
    assert.equal(dSpec.kind, 17);
    assert.equal(dSpec.variantIdx, 3);
  });

  it("supports freehand-drawn 3D Warp Rifts with Catmull-Rom spline, 3-layer volumetric ribbon mesh, palettes, and spline wisps", () => {
    assert.ok(WARP_RIFT_PALETTES.cicatrix && WARP_RIFT_PALETTES.tzeentch && WARP_RIFT_PALETTES.khorne && WARP_RIFT_PALETTES.nurgle && WARP_RIFT_PALETTES.void);
    assert.equal(resolveRiftPalette("unknown").key, "cicatrix");

    // Simulate a dense noisy brush drag stroke and resample into clean control points
    const rawStroke = [];
    for (let i = 0; i <= 30; i++) {
      rawStroke.push([-260 + i * 11, 80 + Math.sin(i * 0.25) * 65]);
    }
    const resampled = resampleRiftPath(rawStroke, 14);
    assert.ok(resampled.path.length >= 4 && resampled.path.length <= 14, `Expected 4..14 resampled points, got ${resampled.path.length}`);
    assert.ok(resampled.length > 300);
    assert.ok(resampled.suggestedTier >= 2);
    assert.equal(normalizeRiftPath(resampled.path).length, resampled.path.length);

    const measured = measureRiftPath(resampled.path);
    assert.ok(measured.radius > 100);
    const spline = sampleRiftSpline(resampled.path, 40);
    assert.equal(spline.length, 41);
    assert.ok(Math.abs(spline[0].u) < 1e-4 && Math.abs(spline[40].u - 1) < 1e-4);

    // Build 3D volumetric ribbon geometry (main tear + dihedral vertical veils + forked side-cracks)
    const geom = buildRiftRibbonGeometry(resampled.path, 68, 42);
    assert.ok(geom.vertexCount > 600, `Expected >600 vertices for 3-layer volumetric rift, got ${geom.vertexCount}`);
    assert.equal(geom.arr.length, geom.vertexCount * 9);
    const layers = new Set();
    for (let i = 0; i < geom.arr.length; i += 9) {
      assert.ok(Number.isFinite(geom.arr[i]) && Number.isFinite(geom.arr[i + 1]) && Number.isFinite(geom.arr[i + 2]));
      layers.add(geom.arr[i + 5]);
    }
    assert.ok(layers.has(0) && layers.has(1) && layers.has(2), "Ribbon geometry must include main tear (0), 3D veils (1), and side cracks (2)");

    for (const u of ["uViewProj", "uTime", "uSeed"]) assert.ok(RIFT_RIBBON_VS.includes(u));
    for (const u of ["uCamEye", "uArcLen", "uTier", "uHighlight", "uAbyssCol", "uEdgeCol", "uCoreCol", "uBoltCol"]) {
      assert.ok(RIFT_RIBBON_FS.includes(u), `RIFT_RIBBON_FS missing ${u}`);
    }

    // Drawn rift item in collectBodies3D + spline-scattered vKind=4.0 wisps in buildBeltBuffer
    const drawn = buildManualCelestialBody({
      bodyType: "warpRift",
      name: "Великий Разлом Системы",
      riftTier: 3,
      riftWidth: 68,
      riftPalette: "tzeentch",
      riftPath: resampled.path,
      orbitPos: [CX + measured.centroid[0], CY + measured.centroid[1]]
    });
    drawn.id = drawn._id;
    const actor = makeMockActor("drawn-rift-sys", [drawn], { starConfig: STAR_CONFIGS.starless });
    const lay = layoutSystem(actor, true); lay.actor = actor; lay.actorId = actor.id;
    const s3d = makeMockS3D(0); rebuildSystemSpecs(s3d, lay);
    const { bodies3D } = collectBodies3D(s3d, lay, true);
    const entry = bodies3D.find(b => b.id === drawn.id);
    assert.ok(entry && entry.isWarpRift && entry.hasRiftPath);
    assert.equal(entry.riftWidth, 68);
    assert.equal(entry.riftPalette.key, "tzeentch");

    const belt = buildBeltBuffer(lay);
    let riftWisps = 0;
    for (let i = 3; i < belt.arr.length; i += 7) if (belt.arr[i] < -250) riftWisps++;
    assert.ok(riftWisps >= 64, `Expected >=64 spline-distributed rift wisps, got ${riftWisps}`);
  });
});

describe("Feature 3: Planetoids (Dwarf Worlds)", () => {
  it("planetoids orbit normally and have noticeably smaller 2D and 3D radii than full planets", () => {
    assert.ok(BODY_TYPES.planetoid && BODY_SIZES.planetoid);
    assert.ok(SPHERICAL_BODY_TYPES.has("planetoid"));
    assert.ok(ORBITING.has("planetoid"));

    const st = buildManualCelestialBody({ bodyType: "star", starClass: "yellowDwarf", name: "Солнце" });
    const pl = buildManualCelestialBody({ bodyType: "planet", bodySize: "standard", name: "Терра" });
    const pd = buildManualCelestialBody({ bodyType: "planetoid", name: "Церера" });
    st.id = st._id; pl.id = pl._id; pd.id = pd._id;
    assert.equal(pd.system.bodySize, "planetoid");
    assert.ok(bodySize(pd.system) < bodySize(pl.system), "2D planetoid size must be smaller than planet");

    const actor = makeMockActor("pld-sys", [st, pl, pd]);
    const lay = layoutSystem(actor, true); lay.actor = actor; lay.actorId = actor.id;
    const s3d = makeMockS3D(0); rebuildSystemSpecs(s3d, lay);
    const { bodies3D } = collectBodies3D(s3d, lay, true);
    const p3 = bodies3D.find(b => b.id === pl.id);
    const d3 = bodies3D.find(b => b.id === pd.id);
    assert.ok(p3 && d3, "Both planet and planetoid must appear in bodies3D");
    assert.equal(d3.isSphere, true);
    assert.equal(d3.isPlanetoid, true);
    assert.ok(d3.r >= 9.0 && d3.r <= 13.0, `Unexpected 3D planetoid radius: ${d3.r}`);
    assert.ok(d3.r < p3.r * 0.78, `Planetoid radius (${d3.r}) must be distinctly smaller than planet (${p3.r})`);
    assert.ok(BODY_FS.includes("uIsPlanetoid") && BODY_FS.includes("planetoidRadius"));
    assert.ok(PLANET_FS.includes("uIsPlanetoid") && PLANET_FS.includes("planetoidRadius"));
  });
});

describe("Feature 4: Shattered Worlds", () => {
  it("supports both worldClass='shattered' and independent system.shattered checkbox on any planet/planetoid", () => {
    assert.ok(WORLD_CLASSES.shattered);
    const b1 = buildManualCelestialBody({ bodyType: "planet", worldClass: "shattered", name: "Кадия-Обломки" });
    const b2 = buildManualCelestialBody({ bodyType: "planet", worldClass: "agri", shattered: true, name: "Расколотый Сад" });
    const b3 = buildManualCelestialBody({ bodyType: "planetoid", shattered: true, name: "Треснувший Планетоид" });
    b1.id = b1._id; b2.id = b2._id; b3.id = b3._id;

    assert.equal(b1.system.shattered, true);
    assert.equal(b2.system.shattered, true);
    assert.equal(b3.system.shattered, true);

    for (const b of [b1, b2, b3]) {
      const sp = resolveDiverseBodySpec(b, 0, 3, new Set());
      assert.equal(sp.shattered, 1, `Expected spec.shattered === 1 for ${b.name}`);
      assert.ok(sp.shatteredShardsUrl?.includes("shattered-shards.glb"), `Expected 3D shards GLB for ${b.name}`);
      const dp = resolvePlanet3DSpec({
        id: b.id, name: b.name, bodyType: b.system.bodyType,
        worldClass: b.system.worldClass, shattered: b.system.shattered
      });
      assert.equal(dp.shattered, 1, `Expected dossier spec.shattered === 1 for ${b.name}`);
    }
    assert.ok(BODY_FS.includes("rimBreak") && BODY_FS.includes("uWriteDepth") && BODY_FS.includes("uShattered == 1"));
    assert.ok(!BODY_FS.includes("dustChip"), "Old flat 2D billboard shard blobs should be removed in favor of 3D shattered-shards.glb");
    assert.ok(PLANET_FS.includes("shatterVoid") && PLANET_FS.includes("uWriteDepth"));
  });
});

describe("Feature 5: Starless Systems", () => {
  it("handles 0-star layout, void/rift moods, and does NOT fabricate fake stars on Sector Map", () => {
    assert.ok(STAR_CONFIGS.starless);
    const pl = buildManualCelestialBody({ bodyType: "planet", name: "Блуждающий Мир" });
    pl.id = pl._id;

    // 1. Cold starless system (no rift)
    const actorVoid = makeMockActor("void-sys", [pl], { starConfig: STAR_CONFIGS.starless });
    const layVoid = layoutSystem(actorVoid, true); layVoid.actor = actorVoid; layVoid.actorId = actorVoid.id;
    assert.equal(layVoid.hasStar, false);
    assert.equal(layVoid.groups[0].stars.length, 0);
    const moodVoid = resolveSystemMood(layVoid, DEFAULT_VIS);
    assert.equal(moodVoid.hasStar, false);
    assert.equal(moodVoid.hasWarpRift, false);
    assert.ok(SKY_FS.includes("uHasStar"));

    const s3dVoid = makeMockS3D(0); rebuildSystemSpecs(s3dVoid, layVoid);
    const colVoid = collectBodies3D(s3dVoid, layVoid, true);
    assert.equal(colVoid.hasStar, false);

    // Sector Map must NOT fabricate a yellowDwarf!
    const secOrbVoid = collectSectorSystemOrbiters({ id: actorVoid.id, name: actorVoid.name, actor: actorVoid }, { isGM: true });
    assert.equal(secOrbVoid.stars.length, 0);
    assert.equal(secOrbVoid.starless, true);
    const secStarSpecVoid = resolveSectorStarSpec({ id: actorVoid.id, name: actorVoid.name, actor: actorVoid });
    assert.equal(secStarSpecVoid.starless, true);
    assert.equal(secStarSpecVoid.hasWarpRift, false);

    // 2. Starless system WITH central Warp Rift
    const rift = buildManualCelestialBody({ bodyType: "warpRift", name: "Око Пустоты", riftTier: 3, orbitPos: [CX, CY] });
    rift.id = rift._id;
    const actorRift = makeMockActor("rift-sys", [pl, rift], { starConfig: STAR_CONFIGS.starless });
    const layRift = layoutSystem(actorRift, true); layRift.actor = actorRift; layRift.actorId = actorRift.id;
    const moodRift = resolveSystemMood(layRift, DEFAULT_VIS);
    assert.equal(moodRift.hasStar, false);
    assert.equal(moodRift.hasWarpRift, true);
    assert.ok(moodRift.moodB[0] > moodVoid.moodB[0], "Warp rift void mood should be warmer crimson than cold indigo");

    const s3dRift = makeMockS3D(0); rebuildSystemSpecs(s3dRift, layRift);
    const colRift = collectBodies3D(s3dRift, layRift, true);
    assert.equal(colRift.mainStarPos[0], 0);
    assert.equal(colRift.mainStarPos[2], 0);
    assert.ok(colRift.mainStarPos[1] >= 0);
    const secStarSpecRift = resolveSectorStarSpec({ id: actorRift.id, name: actorRift.name, actor: actorRift });
    assert.equal(secStarSpecRift.starless, true);
    assert.equal(secStarSpecRift.hasWarpRift, true);
  });
});

describe("Feature 6: Mass Shipwrecks / Fleet Battleground (Composite Body)", () => {
  it("normalizes arbitrary faction mixes to exact 100% and deterministically generates 3–80 instances", () => {
    assert.ok(BODY_TYPES.shipGraveyard);
    assert.ok(Object.keys(GRAVEYARD_PRESETS).length >= 5);
    assert.ok(GRAVEYARD_SHAPES.cluster && GRAVEYARD_SHAPES.arc && GRAVEYARD_SHAPES.ring);

    // All-zero fallback sums to 100
    const z = normalizeGraveyardConfig({ count: 2, spread: 10, mix: { imperial: 0, chaos: 0 } });
    assert.equal(z.count, 3, "min count clamped to 3");
    assert.equal(z.spread, 24, "min spread clamped to 24");
    assert.equal(Object.values(z.pcts).reduce((a, b) => a + b, 0), 100);

    // Arbitrary uneven weights normalize to exact 100%
    const odd = normalizeGraveyardConfig({
      count: 35,
      spread: 110,
      shape: "arc",
      seed: 4242,
      includeHulks: false,
      mix: { imperial: 33, chaos: 33, aeldari: 33, ork: 0, necron: 0, drukhari: 0, tyranid: 0, hulk: 0 }
    });
    assert.equal(Object.values(odd.pcts).reduce((a, b) => a + b, 0), 100);

    // Determinism across repeated runs
    const run1 = generateGraveyardInstances(odd, [220, 0, -140], 260);
    const run2 = generateGraveyardInstances(odd, [220, 0, -140], 260);
    assert.equal(run1.length, 35);
    assert.deepEqual(run1, run2, "Same seed must produce byte-identical graveyard layout");

    // Verify all 3 shapes produce finite positions and valid faction GLB URLs
    for (const shape of ["cluster", "arc", "ring"]) {
      const inst = generateGraveyardInstances({
        count: 16, spread: 80, shape, seed: 777, includeHulks: true,
        mix: { imperial: 25, chaos: 25, aeldari: 25, necron: 25 }
      }, [180, 0, 90], 200);
      assert.equal(inst.length, 16);
      assert.ok(inst.some(w => w.faction === "hulk"), `includeHulks should place a central hulk (${shape})`);
      for (const w of inst) {
        assert.ok(w.glbUrl.endsWith(".glb"), `Invalid glbUrl: ${w.glbUrl}`);
        assert.ok(w.pos.every(Number.isFinite), "Non-finite wreck coordinate");
        assert.ok(w.scale > 0.3 && w.scale < 2.2, `Out-of-range wreck scale: ${w.scale}`);
      }
    }

    // Integration inside collectBodies3D as a single composite item
    const gyItem = buildManualCelestialBody({
      bodyType: "shipGraveyard",
      name: "Битва у Врат",
      graveyard: { ...defaultGraveyardConfig(9001), count: 24, mix: { imperial: 50, aeldari: 30, drukhari: 20 } },
      orbitPos: [CX + 260, CY - 120]
    });
    gyItem.id = gyItem._id;
    const actor = makeMockActor("gy-sys", [gyItem], { starConfig: STAR_CONFIGS.starless });
    const lay = layoutSystem(actor, true); lay.actor = actor; lay.actorId = actor.id;
    const s3d = makeMockS3D(0); rebuildSystemSpecs(s3d, lay);
    const { bodies3D } = collectBodies3D(s3d, lay, true);
    const entry = bodies3D.find(b => b.id === gyItem.id);
    assert.ok(entry && entry.isGraveyard, "Graveyard entry must have isGraveyard: true");
    assert.equal(entry.graveyardInstances.length, 24);
    assert.ok(formatGraveyardMixSummary(gyItem.system.graveyard).includes("24 ост."));
    assert.ok(resolveWreckGlbUrl("aeldari").includes("wreck-aeldari.glb"));
  });

  it("editor tools and RU/EN hotkeys expose planetoid, warpRift, and shipGraveyard", () => {
    const keys = new Set(SYS_TOOLS.map(t => t.key));
    assert.ok(keys.has("planetoid"));
    assert.ok(keys.has("warpRift"));
    assert.ok(keys.has("shipGraveyard"));
    assert.equal(SYS_TOOL_HOTKEYS.o, "planetoid");
    assert.equal(SYS_TOOL_HOTKEYS.щ, "planetoid");
    assert.equal(SYS_TOOL_HOTKEYS.r, "warpRift");
    assert.equal(SYS_TOOL_HOTKEYS.к, "warpRift");
    assert.equal(SYS_TOOL_HOTKEYS.k, "shipGraveyard");
    assert.equal(SYS_TOOL_HOTKEYS.л, "shipGraveyard");
  });
});
