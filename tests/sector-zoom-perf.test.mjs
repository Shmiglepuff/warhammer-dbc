import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { HololithCamera } from "../module/apps/sector/map-cam3d.mjs";
import {
  CLIP_PAD_DEFAULT,
  clipSegmentToRect,
  clipPathBegin,
  clipPathWorld,
  clipPathAtlas,
  clipPathClose,
  clipPathEnd,
  clipPathAllFront,
  traceClippedPolygon,
  traceClippedScreenSegment,
  traceClippedScreenPolyline
} from "../module/apps/sector/overlay2d/clip-2d.mjs";
import { traceProjectedPoly } from "../module/apps/sector/overlay2d/primitives.mjs";
import { cullSceneUniformsForCamera } from "../module/apps/sector/webgl/bloom-pipeline.mjs";
import { SubsectorWallsGL } from "../module/apps/sector/webgl/subsector-walls-gl.mjs";
import { WarpRoutesGL } from "../module/apps/sector/warp-routes-gl.mjs";
import { BODY_FS } from "../module/apps/sector/system3d/shaders.mjs";
import { renderSystemSceneGL } from "../module/apps/sector/system3d/scene-gl.mjs";
import { PLANET_FS } from "../module/apps/sector/webgl/planet-3d-shaders.mjs";
import { scanUndeclaredIdentifiers } from "../tools/validate-system.mjs";

const ROOT = process.cwd();

function makeRecorderCtx() {
  const pts = [];
  let moves = 0;
  let lines = 0;
  let closes = 0;
  return {
    pts,
    get moves() { return moves; },
    get lines() { return lines; },
    get closes() { return closes; },
    moveTo(x, y) { moves++; pts.push([x, y]); },
    lineTo(x, y) { lines++; pts.push([x, y]); },
    closePath() { closes++; }
  };
}

function assertAllCoordsClamped(pts, vw, vh, pad = CLIP_PAD_DEFAULT) {
  const minX = -pad - 1e-6, maxX = vw + pad + 1e-6;
  const minY = -pad - 1e-6, maxY = vh + pad + 1e-6;
  for (const [x, y] of pts) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `Non-finite canvas coordinate emitted: (${x}, ${y})`);
    assert.ok(x >= minX && x <= maxX, `Emitted X=${x} outside [${minX}, ${maxX}]`);
    assert.ok(y >= minY && y <= maxY, `Emitted Y=${y} outside [${minY}, ${maxY}]`);
  }
}

test("1. clip-2d clamps extreme close-zoom near-plane rings, routes, and polygons to [-pad, vw+pad] (prevents Skia dash hang)", () => {
  const vw = 1280, vh = 720;
  const cam = new HololithCamera();
  cam.cw = 2400;
  cam.ch = 1600;
  cam.vw = vw;
  cam.vh = vh;
  // Максимальное приближение с сильным перспективным наклоном прямо над узлом
  cam.tx = 0;
  cam.tz = 0;
  cam.minDist = 80;
  cam.dist = 180;
  cam.pitch = 0.55;
  cam.yaw = 0.45;
  cam.updateMatrices();

  // 1a. Huge world orbit ring crossing right behind the camera near plane (would blow up to ±1,000,000 px unclipped!)
  const ctxRing = makeRecorderCtx();
  clipPathBegin(ctxRing, cam);
  const segs = 96;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    clipPathWorld(Math.cos(a) * 650, 0, Math.sin(a) * 650);
  }
  const drewRing = clipPathEnd();
  assert.equal(drewRing, true, "Close-zoom ring crossing viewport must emit visible segments");
  assert.equal(clipPathAllFront(), false, "Large ring around close camera must detect vertices behind near plane");
  assert.ok(ctxRing.lines >= 4, "Must emit multiple clipped segments");
  assertAllCoordsClamped(ctxRing.pts, vw, vh);

  // 1b. Huge atlas polygon crossing behind camera (faction ring / subsector border)
  const poly = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    poly.push([1200 + Math.cos(a) * 900, 800 + Math.sin(a) * 900]);
  }
  const ctxPoly = makeRecorderCtx();
  const drewPoly = traceProjectedPoly(ctxPoly, cam, poly);
  assert.equal(drewPoly, true, "Visible polygon spanning near-plane must render");
  assert.equal(ctxPoly.closes, 1);
  assertAllCoordsClamped(ctxPoly.pts, vw, vh);

  // 1c. World-space polygon with 300+ vertices (exercises Sutherland-Hodgman buffer growth copy)
  const bigPoly = [];
  for (let i = 0; i < 320; i++) {
    const a = (i / 320) * Math.PI * 2;
    bigPoly.push([Math.cos(a) * 400, 0, Math.sin(a) * 400]);
  }
  const ctxBig = makeRecorderCtx();
  assert.equal(traceClippedPolygon(ctxBig, cam, bigPoly, { isWorld: true }), true);
  assertAllCoordsClamped(ctxBig.pts, vw, vh);

  // 1d. Pathological 2D screen coordinates (±5,000,000 px, NaN, Infinity)
  const out = new Float64Array(4);
  assert.equal(clipSegmentToRect(-5e6, -5e6, 5e6, 5e6, -96, -96, vw + 96, vh + 96, out), true);
  assertAllCoordsClamped([[out[0], out[1]], [out[2], out[3]]], vw, vh);
  assert.equal(clipSegmentToRect(NaN, 0, 100, 100, 0, 0, vw, vh, out), false);
  assert.equal(clipSegmentToRect(0, Infinity, 100, 100, 0, 0, vw, vh, out), false);

  const ctxScr = makeRecorderCtx();
  assert.equal(traceClippedScreenSegment(ctxScr, -9e5, 360, 9e5, 360, vw, vh), true);
  assert.equal(traceClippedScreenPolyline(ctxScr, [[-8e5, -8e5], [640, 360], [8e5, 8e5]], vw, vh), true);
  assertAllCoordsClamped(ctxScr.pts, vw, vh);

  // 1e. Atlas streaming close helper
  const ctxAt = makeRecorderCtx();
  clipPathBegin(ctxAt, cam);
  clipPathAtlas(1200 - 40, 800 - 40);
  clipPathAtlas(1200 + 40, 800 - 40);
  clipPathAtlas(1200 + 40, 800 + 40);
  clipPathClose();
  assert.equal(clipPathEnd(), true);
  assertAllCoordsClamped(ctxAt.pts, vw, vh);
});

test("2. cullSceneUniformsForCamera culls off-screen zones/lights on close zoom and preserves uZoneLayer indices", () => {
  const cam = new HololithCamera();
  cam.cw = 3200;
  cam.ch = 2400;
  cam.vw = 1280;
  cam.vh = 720;
  cam.tx = 0;
  cam.tz = 0;
  cam.minDist = 80;
  cam.dist = 240;
  cam.pitch = 0.62;
  cam.yaw = 0;
  cam.updateMatrices();

  const MAX_Z = 32, MAX_L = 40;
  const host = {
    _zoneCount: 5,
    _zonePosRad: new Float32Array(MAX_Z * 4),
    _zoneMeta: new Float32Array(MAX_Z * 4),
    _zoneCol: new Float32Array(MAX_Z * 3),
    _visZonePosRad: new Float32Array(MAX_Z * 4),
    _visZoneMeta: new Float32Array(MAX_Z * 4),
    _visZoneCol: new Float32Array(MAX_Z * 3),
    _visZoneLayer: new Float32Array(MAX_Z),
    _lightCount: 4,
    _lightPos: new Float32Array(MAX_L * 4),
    _lightCol: new Float32Array(MAX_L * 3),
    _visLightPos: new Float32Array(MAX_L * 4),
    _visLightCol: new Float32Array(MAX_L * 3)
  };

  // Zone 0, 1, 2: far away (should be culled). Zone 3: right at origin (visible, original SDF layer=3!). Zone 4: far away.
  const zCoords = [
    [-1500, -1500, 80, 80],
    [1500, -1400, 90, 90],
    [-1400, 1500, 70, 70],
    [10, -5, 65, 55],
    [1600, 1600, 60, 60]
  ];
  zCoords.forEach((z, i) => {
    host._zonePosRad.set(z, i * 4);
    host._zoneMeta.set([1, 0, 1.0, 1.0], i * 4);
    host._zoneCol.set([0.2 + i * 0.1, 0.5, 0.8], i * 3);
  });

  // Light 0, 2: far away. Light 1, 3: near origin.
  const lCoords = [
    [-1400, -1400, 60, 1],
    [15, 10, 70, 1],
    [1500, 1500, 50, 1],
    [-25, 20, 55, 1]
  ];
  lCoords.forEach((l, i) => {
    host._lightPos.set(l, i * 4);
    host._lightCol.set([1, 0.8, 0.5], i * 3);
  });

  const { visZ, visL } = cullSceneUniformsForCamera(host, cam, 1280 / 720, 1600);
  assert.equal(visZ, 1, "Only the zone near the close camera should survive frustum culling");
  assert.equal(host._visZoneLayer[0], 3, "uZoneLayer must preserve the original texture-array slice index (3)");
  assert.equal(host._visZonePosRad[0], 10);
  assert.equal(visL, 2, "Only the 2 lights near the close camera should survive frustum culling");
});

test("3. SubsectorWallsGL.sync & WarpRoutesGL.sync hit O(1) cache on unchanged frames and invalidate on mutation", () => {
  let wallUploads = 0;
  let routeUploads = 0;
  const makeMockGl = (onUpload) => ({
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, DYNAMIC_DRAW: 6, FLOAT: 7,
    createShader: () => ({}),
    shaderSource: () => {},
    compileShader: () => {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    deleteShader: () => {},
    createProgram: () => ({}),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => "",
    deleteProgram: () => {},
    getUniformLocation: () => 1,
    createVertexArray: () => ({}),
    bindVertexArray: () => {},
    createBuffer: () => ({}),
    bindBuffer: () => {},
    enableVertexAttribArray: () => {},
    vertexAttribPointer: () => {},
    bufferData: () => { onUpload(); }
  });

  const wallsGl = new SubsectorWallsGL(makeMockGl(() => { wallUploads++; }));
  const atlas = {
    canvas: { w: 2000, h: 1400 },
    subsectors: [
      { id: "sub1", color: "#58c4dd", gmOnly: false, poly: [[100, 100], [500, 100], [500, 400], [100, 400]] }
    ],
    routes: [
      { id: "r1", a: "s1", b: "s2", kind: "stable", gmOnly: false }
    ]
  };
  wallsGl.sync(atlas, { isGM: true, selSubId: "", hovSubId: "" });
  assert.equal(wallUploads, 1);
  // Identical subsequent frames must hit the O(1) numeric hash fast-path without re-uploading VBO
  wallsGl.sync(atlas, { isGM: true, selSubId: "", hovSubId: "" });
  wallsGl.sync(atlas, { isGM: true, selSubId: "", hovSubId: "" });
  assert.equal(wallUploads, 1, "Unchanged subsectors must NOT re-upload wall VBO");
  // In-place vertex edit must invalidate hash and trigger upload
  atlas.subsectors[0].poly[0][0] = 140;
  wallsGl.sync(atlas, { isGM: true, selSubId: "", hovSubId: "" });
  assert.equal(wallUploads, 2, "In-place polygon edit must invalidate O(1) cache and re-upload VBO");

  const routesGl = new WarpRoutesGL(makeMockGl(() => { routeUploads++; }));
  const nodes = {
    s1: { id: "s1", pos: [300, 300], discovered: true },
    s2: { id: "s2", pos: [900, 500], discovered: true }
  };
  routesGl.sync(atlas, nodes, { isGM: true });
  const firstUploads = routeUploads;
  assert.ok(firstUploads >= 1);
  routesGl.sync(atlas, nodes, { isGM: true });
  routesGl.sync(atlas, nodes, { isGM: true });
  assert.equal(routeUploads, firstUploads, "Unchanged routes must hit O(1) cache");
  nodes.s1.pos[0] = 360;
  routesGl.sync(atlas, nodes, { isGM: true });
  assert.ok(routeUploads > firstUploads, "In-place node position edit must invalidate O(1) cache");
});

test("4. System3D & Dossier shaders eliminate Windows ANGLE/FXC Voronoi unroll-bomb in planetoidRadius()", () => {
  for (const [name, src] of [["system3d/BODY_FS", BODY_FS], ["planet-3d/PLANET_FS", PLANET_FS]]) {
    const fnMatch = src.match(/float\s+planetoidRadius\s*\([^)]*\)\s*\{[\s\S]*?\n\}/);
    assert.ok(fnMatch, `${name} must keep planetoidRadius() helper`);
    assert.ok(!fnMatch[0].includes("voronoiCrater3"), `${name} planetoidRadius() must NOT call voronoiCrater3 inside raymarch loop (prevents Windows FXC unroll hang)`);
    assert.ok(src.includes("voronoiCrater3("), `${name} should keep post-hit crater shading outside the raymarch loop`);
  }
});

test("5. Context persistence, transition ceilings, context-loss 2D fallback & close-zoom body cap invariants hold", () => {
  const sys3dSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system-3d.mjs"), "utf8");
  assert.match(sys3dSrc, /export function stopSystem3D\(release = false\)/, "stopSystem3D must default to pause-only (release=false) to keep WebGL2 warm");
  assert.match(sys3dSrc, /if \(release\) disposeSystem3DResources\(\)/, "Only explicit release=true disposes System3D WebGL2 resources");

  const camSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-camera.mjs"), "utf8");
  assert.match(camSrc, /Promise\.race\(/, "enterSystem must bound fly/module load with Promise.race ceilings");
  assert.match(camSrc, /finally\s*\{[\s\S]*_layerTransition\s*=\s*false[\s\S]*setGlobesNavPaused\(false\)/, "enterSystem/exitSystem must clear transition lock and unpause globes in finally");
  assert.match(camSrc, /globalThis\.requestIdleCallback/, "prefetchSystem3D must guard requestIdleCallback via globalThis");

  const mapGlSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-webgl.mjs"), "utf8");
  assert.match(mapGlSrc, /_ctxLostTimer/, "SectorHololithGL must schedule automatic 2D fallback if WebGL context does not restore");
  assert.match(mapGlSrc, /renderScale\s*=/, "SectorHololithGL must scale internal render resolution smoothly while camera moves");

  const bodiesSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/sector-bodies-gl.mjs"), "utf8");
  assert.match(bodiesSrc, /maxScreenWorldR/, "SectorBodiesGL must cap close-zoom screen pixel radius to avoid fullscreen quad fillrate spikes");
  assert.match(bodiesSrc, /_itemsMetaCache/, "SectorBodiesGL must cache system item metadata in O(1) WeakMap");

  const cssSrc = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sector.css"), "utf8");
  const svInMatch = cssSrc.match(/@keyframes\s+svIn\s*\{[\s\S]*?\n\}/);
  assert.ok(svInMatch, "svIn keyframe must exist");
  assert.ok(!svInMatch[0].includes("filter:blur"), "svIn keyframe must not run expensive fullscreen filter:blur during system reveal");
});

test("6. Hardware WebGL2 2D/3D noise textures & parallel Sphere/FX BODY_FS split eliminate FXC shader compile hangs", () => {
  const sysShaderSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/system3d/shaders.mjs"), "utf8");
  assert.match(sysShaderSrc, /BODY_PASS_SPHERE/, "BODY_FS must support parallel sphere-only compilation");
  assert.match(sysShaderSrc, /BODY_PASS_FX/, "BODY_FS must support parallel FX-only compilation");
  assert.match(sysShaderSrc, /bodyFxProg/, "createSystem3DPrograms must emit split bodyFxProg");
  assert.match(sysShaderSrc, /uniform highp sampler3D uNoise3D/, "BODY_FS must sample hardware 3D noise/Voronoi texture");

  const planetShaderSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/planet-3d-shaders.mjs"), "utf8");
  assert.match(planetShaderSrc, /uniform highp sampler3D uNoise3D/, "PLANET_FS must sample hardware 3D noise/Voronoi texture");

  const galaxyShaderSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/webgl/shaders.mjs"), "utf8");
  assert.match(galaxyShaderSrc, /uniform sampler2D uNoise2D/, "GALAXY_FS must sample hardware 2D noise texture");
});

test("7. renderSystemSceneGL renders ready 3D ships without ReferenceError and balances GLB batching", async () => {
  const cam = new HololithCamera();
  cam.configure({ canvas: { w: 1400, h: 1400 } }, 1280, 720);
  cam.jumpTo({ tx: 0, tz: 0, dist: 900, pitch: 0.72, yaw: -0.25 });

  let beginBatchCalls = 0;
  let endBatchCalls = 0;
  const drawnUrls = [];
  const noop = () => {};
  const gl = {
    BLEND: 1, DEPTH_TEST: 2, CULL_FACE: 3, DEPTH_BUFFER_BIT: 4,
    TRIANGLES: 5, SRC_ALPHA: 6, ONE_MINUS_SRC_ALPHA: 7,
    isContextLost: () => false,
    viewport: noop, disable: noop, enable: noop, blendFunc: noop,
    depthMask: noop, clear: noop, useProgram: noop, bindVertexArray: noop,
    uniform1i: noop, uniform1f: noop, uniform2f: noop, uniform3f: noop, uniform3fv: noop,
    uniformMatrix4fv: noop, drawArrays: noop
  };
  const S3D = {
    gl,
    _contextLost: false,
    cam,
    time: 12.5,
    hoverId: "",
    _modelMat: new Float32Array(16),
    emptyVao: {},
    quadVao: {},
    skyProg: { prog: {}, u: {} },
    bodyProg: { prog: {}, u: {} },
    bodyFxProg: { prog: {}, u: {} },
    glb: {
      isReady: url => url === "/ship.glb",
      isFailed: () => false,
      ensureLoaded: noop,
      beginBatch: () => { beginBatchCalls++; },
      endBatch: () => { endBatchCalls++; },
      draw: url => { drawnUrls.push(url); return true; }
    }
  };
  const gpuShipIds = renderSystemSceneGL(S3D, {
    pw: 1280, ph: 720, vw: 1280, vh: 720, dpr: 1,
    lay: { actorId: "sys1", systemZones: [] },
    vis: { bgRgb: [0.02, 0.03, 0.06] },
    mood: { moodA: [0.1, 0.1, 0.2], moodB: [0.3, 0.2, 0.1], isBH: 0 },
    bodies3D: [{
      id: "star1", isStar: true, is3D: true, pos: [0, 0, 0], r: 60,
      spec: { kind: 10, seed: 17, colA: [1, 0.8, 0.4], colB: [1, 0.4, 0.1], atmo: [1, 0.6, 0.2] }
    }],
    mainStarPos: [0, 0, 0], mainStarCol: [1, 0.85, 0.55], mainStarRad: 60,
    ships3D: [{
      f: { id: "ship1", rel: "player" },
      glbUrl: "/ship.glb",
      shipWorld: [140, 6, 40],
      yaw: 0.4, pitch: 0, roll: -0.1,
      colRgb: [0.9, 0.75, 0.45]
    }]
  });

  assert.equal(gpuShipIds.has("ship1"), true, "Ready 3D ship must be drawn and recorded in gpuShipIds");
  assert.deepEqual(drawnUrls, ["/ship.glb"]);
  assert.equal(beginBatchCalls, 1);
  assert.equal(endBatchCalls, 1, "GLB batch must always be closed cleanly");

  // Also ensure scanUndeclaredIdentifiers catches bare undeclared LHS assignments in non-class modules
  const tmpFile = path.join(ROOT, ".tmp-undef-lhs-check.mjs");
  try {
    fs.writeFileSync(tmpFile, "export function f() { undeclaredFlag = false; }\n", "utf8");
    const res = await scanUndeclaredIdentifiers(ROOT, [{ relPath: ".tmp-undef-lhs-check.mjs", absPath: tmpFile }]);
    assert.equal(res.hits.length, 1);
    assert.deepEqual(res.hits[0].ids, ["undeclaredFlag"]);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
