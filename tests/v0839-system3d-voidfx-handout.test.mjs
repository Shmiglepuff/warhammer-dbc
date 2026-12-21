// tests/v0839-system3d-voidfx-handout.test.mjs
// Юнит-тесты для 3D-эффектов пустотного боя (Task 1B) и PNG/Журнал-экспортёра карты системы (Task 1C).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  VOID_FX_KINDS,
  LANCE_PALETTES,
  normalizeVoidFxKind,
  getVoidFxSystemState,
  setVoidFxToggles,
  addManeuverArrow,
  clearManeuverArrows,
  getVoidFxStateSig,
  isVoidFxOverlayActive,
  pushVoidFx,
  clearExpiredVoidFx,
  getActiveVoidFx,
  hasActiveVoidFx,
  clearAllVoidFx,
  emitSystemVoidFx,
  installVoidFxRuntime,
  shipBasisFromYaw,
  computeFiringArcPolygon,
  buildShipFiringArcs,
  evalQuadraticBezier3D,
  evalCubicBezier3D,
  sampleVoidProjectile,
  renderVoidFxOverlay2D,
  buildVoidFxPopoverHtml
} from "../module/apps/sector/system3d/void-fx.mjs";

import {
  slugifySystemFileName,
  collectSystemCartoucheMeta,
  buildHandoutJournalPageHtml,
  buildExportChoiceDialogHtml,
  registerSystem3DCaptureProvider,
  composeSystemHandoutCanvas
} from "../module/apps/sector/system3d/export-handout.mjs";

import { HololithCamera } from "../module/apps/sector/map-cam3d.mjs";

const ROOT = process.cwd();

function makeMockCanvasCtx() {
  const ops = [];
  const grad = { addColorStop() {} };
  return {
    ops,
    font: "",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineDashOffset: 0,
    textAlign: "left",
    textBaseline: "alphabetic",
    save() { ops.push("save"); },
    restore() { ops.push("restore"); },
    beginPath() { ops.push("beginPath"); },
    closePath() { ops.push("closePath"); },
    moveTo(x, y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); },
    lineTo(x, y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); },
    arc(x, y, r) { assert.ok(Number.isFinite(x) && Number.isFinite(y) && r >= 0); ops.push("arc"); },
    ellipse(x, y, rx, ry) { assert.ok(Number.isFinite(x) && Number.isFinite(y) && rx >= 0 && ry >= 0); },
    rect() {},
    clip() {},
    fill() { ops.push("fill"); },
    stroke() { ops.push("stroke"); },
    fillRect() { ops.push("fillRect"); },
    strokeRect() { ops.push("strokeRect"); },
    fillText() { ops.push("fillText"); },
    strokeText() {},
    translate() {},
    rotate() {},
    setLineDash() {},
    measureText(txt) { return { width: String(txt || "").length * 6.5 }; },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    drawImage(img) { ops.push(`drawImage:${img?.tag || "img"}`); }
  };
}

test("1B.1 shipBasisFromYaw & computeFiringArcPolygon align with 3D ship orientation", () => {
  // yaw = 0: prow = -X, starboard = -Z, port = +Z
  const b0 = shipBasisFromYaw(0);
  assert.ok(Math.abs(b0.fwd[0] - (-1)) < 1e-9 && Math.abs(b0.fwd[2]) < 1e-9);
  assert.ok(Math.abs(b0.star[0]) < 1e-9 && Math.abs(b0.star[2] - (-1)) < 1e-9);
  assert.ok(Math.abs(b0.port[0]) < 1e-9 && Math.abs(b0.port[2] - 1) < 1e-9);

  // yaw = +PI/2: prow = +Z, starboard = -X (facing inward on orbit)
  const b90 = shipBasisFromYaw(Math.PI * 0.5);
  assert.ok(Math.abs(b90.fwd[0]) < 1e-9 && Math.abs(b90.fwd[2] - 1) < 1e-9);
  assert.ok(Math.abs(b90.star[0] - (-1)) < 1e-9 && Math.abs(b90.star[2]) < 1e-9);

  // Full sector cone (innerRadius = 0)
  const poly = computeFiringArcPolygon([100, 6, -50], 0, -45, 45, 80, { innerRadius: 0, segments: 8 });
  assert.equal(poly.length, 10); // origin + 9 rim points
  assert.deepEqual(poly[0], [100, 6, -50]);
  for (let i = 1; i < poly.length; i++) {
    const pt = poly[i];
    assert.equal(pt[1], 6, "arc stays on ship orbital plane Y");
    const r = Math.hypot(pt[0] - 100, pt[2] - (-50));
    assert.ok(Math.abs(r - 80) < 1e-6, `outer radius preserved (got ${r})`);
  }

  // Midpoint at 0 deg (index 5) must lie straight ahead along prow (-X)
  assert.ok(Math.abs(poly[5][0] - 20) < 1e-6 && Math.abs(poly[5][2] - (-50)) < 1e-6);

  // Annular cone (innerRadius > 0)
  const ringPoly = computeFiringArcPolygon([0, 0, 0], 0, 45, 135, 100, { innerRadius: 20, segments: 6 });
  assert.equal(ringPoly.length, 14); // 7 outer + 7 inner
  assert.ok(Math.abs(Math.hypot(ringPoly[0][0], ringPoly[0][2]) - 100) < 1e-6);
  assert.ok(Math.abs(Math.hypot(ringPoly[ringPoly.length - 1][0], ringPoly[ringPoly.length - 1][2]) - 20) < 1e-6);
});

test("1B.2 buildShipFiringArcs distinguishes escorts (90°) vs cruisers (90° + 270°) and derives fallback yaw", () => {
  const escort = buildShipFiringArcs({
    shipWorld: [10, 5, 20],
    yaw: 0.4,
    f: { id: "s1", color: "#e8c47a", actor: { system: { shipType: "frigate" } } }
  });
  assert.equal(escort.wideProw, false);
  assert.deepEqual(escort.arcs.map(a => a.key), ["prow90", "star90", "port90"]);

  const cruiser = buildShipFiringArcs({
    shipWorld: [10, 5, 20],
    prevWorld: [15, 5, 20], // moving along -X => yaw = 0
    f: { id: "s2", color: "#8fa8c8", actor: { system: { shipType: "cruiser" } } }
  });
  assert.equal(cruiser.wideProw, true);
  assert.ok(Math.abs(cruiser.yaw) < 1e-9, "fallback yaw computed from shipWorld - prevWorld");
  assert.deepEqual(cruiser.arcs.map(a => a.key), ["prow270", "prow90", "star90", "port90"]);
});

test("1B.3 3D Bezier and projectile interpolation for all 5 void combat FX kinds", () => {
  const from = [0, 6, 0];
  const to = [200, 6, 0];
  assert.deepEqual(evalQuadraticBezier3D(from, [100, 40, 50], to, 0), from);
  assert.deepEqual(evalQuadraticBezier3D(from, [100, 40, 50], to, 1), to);
  assert.deepEqual(evalCubicBezier3D(from, [60, 20, 40], [140, 20, 40], to, 0), from);
  assert.deepEqual(evalCubicBezier3D(from, [60, 20, 40], [140, 20, 40], to, 1), to);

  // Lance phases: charge -> beam -> fade
  assert.equal(sampleVoidProjectile({ kind: "lance" }, 0.05, from, to).phase, "charge");
  const lanceMid = sampleVoidProjectile({ kind: "lance" }, 0.4, from, to);
  assert.equal(lanceMid.phase, "beam");
  assert.equal(lanceMid.beamAlpha, 1);
  assert.equal(sampleVoidProjectile({ kind: "lance" }, 0.9, from, to).phase, "fade");

  // Macrobattery stagger: slot 0 flies early while slot 6 is still queued
  const m0 = sampleVoidProjectile({ kind: "macrobattery", seed: 42 }, 0.12, from, to, 0, 7);
  const m6 = sampleVoidProjectile({ kind: "macrobattery", seed: 42 }, 0.12, from, to, 6, 7);
  assert.equal(m0.phase, "flight");
  assert.equal(m6.phase, "queued");
  assert.ok(m0.pos[0] > 0 && m0.pos[0] < 200);
  const m0Hit = sampleVoidProjectile({ kind: "macrobattery", seed: 42 }, 0.55, from, to, 0, 7);
  assert.equal(m0Hit.phase, "impact");

  // Torpedo homing arc (default 2800ms): curves laterally then converges on target with trail
  assert.equal(VOID_FX_KINDS.torpedo.dur, 2800);
  const torpMid = sampleVoidProjectile({ kind: "torpedo", seed: 99 }, 0.45, from, to, 0, 4);
  assert.equal(torpMid.phase, "flight");
  assert.ok(Math.abs(torpMid.pos[2]) > 15, "torpedo bends along homing arc off direct chord");
  assert.ok(torpMid.trail.length >= 10, "torpedo includes exhaust trail points");
  const torpEnd = sampleVoidProjectile({ kind: "torpedo", seed: 99 }, 0.86, from, to, 0, 4);
  assert.equal(torpEnd.phase, "impact");

  // Boarding twin evasive curves: even & odd assault craft swing opposite sides
  const bEven = sampleVoidProjectile({ kind: "boarding", seed: 7 }, 0.45, from, to, 0, 6);
  const bOdd = sampleVoidProjectile({ kind: "boarding", seed: 7 }, 0.45, from, to, 1, 6);
  assert.equal(bEven.phase, "flight");
  assert.equal(bOdd.phase, "flight");
  assert.ok(bEven.pos[2] * bOdd.pos[2] < 0, "even and odd boarding craft weave on twin opposing arcs");

  // Bombardment strikes within planet radius with expanding shockwave
  const bomb = sampleVoidProjectile({ kind: "bombardment", seed: 123, targetR: 24 }, 0.35, from, to, 0, 5);
  assert.equal(bomb.phase, "strike");
  assert.ok(bomb.beamAlpha > 0 && bomb.shockU > 0);
  const distToCenter = Math.hypot(bomb.strikePos[0] - to[0], bomb.strikePos[2] - to[2]);
  assert.ok(distToCenter <= 24, `bombardment strike stays on planet disk (got ${distToCenter})`);
});

test("1B.4 Active-FX lifecycle, expiration, socket emit, hook mapping, and 2D-projected renderer smoke", () => {
  clearAllVoidFx();
  assert.equal(normalizeVoidFxKind("nova"), "macrobattery");
  assert.equal(normalizeVoidFxKind("торпеды"), "torpedo");
  assert.equal(normalizeVoidFxKind("assault_craft"), "boarding");
  assert.equal(normalizeVoidFxKind("orbital"), "bombardment");

  const fx1 = pushVoidFx({ id: "fx-a", sysId: "sys1", kind: "lance", palette: "azure", dur: 2000, fromPos: [0, 5, 0], toPos: [100, 5, 0] }, 1000);
  assert.ok(fx1);
  assert.equal(fx1.color, LANCE_PALETTES.azure.beam);
  assert.equal(pushVoidFx({ id: "fx-a", sysId: "sys1", kind: "lance" }, 1050), null, "deduplicates by id");
  assert.equal(hasActiveVoidFx(2500, "sys1"), true);
  assert.equal(hasActiveVoidFx(2500, "sys2"), false);
  clearExpiredVoidFx(3500);
  assert.equal(getActiveVoidFx(3500, "sys1").length, 0);

  // Socket emit & Hooks.on("warhammer-dbc.voidCombatFx")
  const emitted = [];
  const hookHandlers = {};
  const prevGame = globalThis.game;
  const prevHooks = globalThis.Hooks;
  try {
    globalThis.game = {
      user: { id: "gm1", isGM: true },
      socket: {
        on() {},
        emit(ch, payload) { emitted.push({ ch, payload }); }
      }
    };
    globalThis.Hooks = {
      on(ev, fn) { hookHandlers[ev] = fn; }
    };
    installVoidFxRuntime();
    const sent = emitSystemVoidFx("sys1", { kind: "torpedo", fromId: "s1", toId: "s2", fromPos: [0, 5, 0], toPos: [120, 5, 40] });
    assert.ok(sent);
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ch, "system.warhammer-dbc");
    assert.equal(emitted[0].payload.type, "sysVoidFx");
    assert.equal(emitted[0].payload.kind, "torpedo");

    if (hookHandlers["warhammer-dbc.voidCombatFx"]) {
      hookHandlers["warhammer-dbc.voidCombatFx"]({ sysId: "sys1", weaponType: "macro", attackerId: "s1", targetId: "s2", localOnly: true });
      assert.ok(getActiveVoidFx(performance.now(), "sys1").some(x => x.kind === "macrobattery"));
    }
  } finally {
    globalThis.game = prevGame;
    globalThis.Hooks = prevHooks;
  }

  // Persistent toggles & maneuver arrows + full overlay render smoke across all 5 FX kinds
  setVoidFxToggles("sys-render", { showFiringArcs: true, showManeuverArrows: true });
  addManeuverArrow("sys-render", { fromKind: "ship", fromId: "s1", toKind: "body", toId: "p1", label: "Перехват" });
  assert.equal(isVoidFxOverlayActive("sys-render"), true);
  assert.ok(getVoidFxStateSig("sys-render").startsWith("1:1:1:"));

  const now = 5000;
  for (const kind of Object.keys(VOID_FX_KINDS)) {
    pushVoidFx({ sysId: "sys-render", kind, fromKind: "ship", fromId: "s1", toKind: "body", toId: "p1", dur: 2800 }, now - 900);
  }
  const cam = new HololithCamera();
  cam.configure({ width: 1400, height: 1400 }, 1200, 720);
  cam.jumpTo({ tx: 0, tz: 0, dist: 620, pitch: 0.78, yaw: -0.3 });

  const mockCtx = makeMockCanvasCtx();
  const s3d = {
    actorId: "sys-render",
    cam,
    time: 4.2,
    bodyPosMap: new Map([["p1", { pos: [140, 0, -60], r: 22 }]]),
    shipPosMap: new Map([["s1", { pos: [-80, 6, 40], r: 16 }]])
  };
  renderVoidFxOverlay2D(s3d, mockCtx, {
    now,
    lay: { actorId: "sys-render" },
    bodies3D: [{ id: "p1", pos: [140, 0, -60], r: 22 }],
    ships3D: [{
      f: { id: "s1", name: "Неукротимый", color: "#e8c47a", actor: { system: { shipType: "cruiser" } } },
      shipWorld: [-80, 6, 40],
      prevWorld: [-90, 6, 40],
      yaw: 0.25,
      flyU: 0.4,
      arcPts: [[-80, 6, 40], [20, 14, -10], [140, 6, -60]],
      sCol: "#e8c47a"
    }],
    vis: { accentHex: "#e8c47a" }
  });
  assert.ok(mockCtx.ops.includes("stroke") && mockCtx.ops.includes("fill"), "renderer issued stroke & fill commands");
  clearManeuverArrows("sys-render");
  setVoidFxToggles("sys-render", { showFiringArcs: false, drawerOpen: false });
  assert.equal(isVoidFxOverlayActive("sys-render"), false);
  clearAllVoidFx();
});

test("1C.1 slugifySystemFileName & collectSystemCartoucheMeta format Russian star classes/configs and respect masking", () => {
  assert.equal(slugifySystemFileName("Врата Скорби IV"), "system-vrata-skorbi-iv.png");
  assert.equal(slugifySystemFileName("  ../<script>  "), "system-script.png");
  assert.equal(slugifySystemFileName("!!!"), "system-star-chart.png");

  const actor = {
    id: "sys-calixis-01",
    name: "Порт Странствие",
    type: "starSystem",
    system: {
      sector: "Сектор Каликсида",
      region: "Предел Коронус",
      starConfig: "closeBinary",
      systemZones: [
        { id: "z1", name: "Ионный Шторм", hidden: false },
        { id: "z2", name: "Секретный Узел ГМ", hidden: true }
      ]
    },
    items: [
      { id: "st1", type: "celestialBody", name: "Альфа", system: { bodyType: "star", starClass: "blueGiant", starGroup: 0 } },
      { id: "st2", type: "celestialBody", name: "Бета", system: { bodyType: "star", starClass: "redDwarf", starGroup: 0 } },
      { id: "pl1", type: "celestialBody", name: "Тарсис Прайм", system: { bodyType: "planet", scouted: true } },
      { id: "pl2", type: "celestialBody", name: "База Еретиков", system: { bodyType: "station", signal: true, scouted: false } },
      { id: "rf1", type: "celestialBody", name: "Пасть Разлома", system: { bodyType: "warpRift", scouted: true } },
      { id: "gy1", type: "celestialBody", name: "Кладбище Флота", system: { bodyType: "shipGraveyard", scouted: true } },
      { id: "bl1", type: "celestialBody", name: "Пояс Обломков", system: { bodyType: "asteroidBelt", scouted: true } }
    ]
  };

  const gmMeta = collectSystemCartoucheMeta(actor, { isGM: true, ships: [{ id: "sh1", name: "Меч Императора" }] });
  assert.equal(gmMeta.starClassLabel, "Голубой гигант");
  assert.equal(gmMeta.starConfigLabel, "Тесная двойная");
  assert.equal(gmMeta.starSummary, "Голубой гигант · Тесная двойная");
  assert.equal(gmMeta.sectorSubtitle, "Сектор Каликсида · Предел Коронус");
  assert.equal(gmMeta.counts.stars, 2);
  assert.equal(gmMeta.counts.planets, 1);
  assert.equal(gmMeta.counts.stations, 1);
  assert.equal(gmMeta.counts.rifts, 1);
  assert.equal(gmMeta.counts.graveyards, 1);
  assert.equal(gmMeta.counts.belts, 1);
  assert.equal(gmMeta.counts.zones, 2);
  assert.equal(gmMeta.counts.ships, 1);
  assert.ok(gmMeta.keyBodies.some(b => b.name === "База Еретиков"));

  const playerMeta = collectSystemCartoucheMeta(actor, { isGM: false });
  assert.equal(playerMeta.counts.zones, 1, "hidden GM zone excluded from player handout");
  assert.ok(!playerMeta.keyBodies.some(b => b.name === "База Еретиков"), "unscouted signal name masked for players");
  assert.ok(playerMeta.keyBodies.some(b => b.name === "Неопознанный сигнал"));

  // Starless system fallback
  const voidMeta = collectSystemCartoucheMeta({ id: "void1", name: "Пустая Безднa", system: {}, items: [] });
  assert.equal(voidMeta.starConfigLabel, "Бесзвёздная (глубокая пустота)");
});

test("1C.2 composeSystemHandoutCanvas calls renderImmediate() BEFORE drawImage(glCanvas) and supports 2D fallback", () => {
  const prevDoc = globalThis.document;
  const order = [];
  const mockCtx = makeMockCanvasCtx();
  const origDrawImage = mockCtx.drawImage.bind(mockCtx);
  mockCtx.drawImage = (img, ...rest) => {
    order.push(`draw:${img?.tag || "img"}`);
    return origDrawImage(img, ...rest);
  };
  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag, "canvas");
        return {
          width: 0,
          height: 0,
          getContext() { return mockCtx; },
          toDataURL() { return "data:image/png;base64,AAAA"; }
        };
      }
    };

    const actor = {
      id: "sys-3d-test",
      name: "Кадия Тест",
      system: { sector: "Кадийские Врата", starConfig: "single" },
      items: [
        { id: "st1", type: "celestialBody", name: "Кадия-Сол", system: { bodyType: "star", starClass: "yellowDwarf" } },
        { id: "pl1", type: "celestialBody", name: "Кадия", system: { bodyType: "planet", scouted: true, zone: "primaryBiosphere" } }
      ]
    };

    // 3D WebGL2 path: renderImmediate MUST fire right before glCanvas drawImage
    registerSystem3DCaptureProvider(() => ({
      actorId: "sys-3d-test",
      glCanvas: { tag: "gl", width: 1280, height: 720 },
      ovCanvas: { tag: "ov", width: 1280, height: 720 },
      renderImmediate: () => { order.push("renderImmediate"); }
    }));

    const res3d = composeSystemHandoutCanvas(actor, { isGM: true });
    assert.equal(res3d.is3D, true);
    assert.deepEqual(order, ["renderImmediate", "draw:gl", "draw:ov"]);

    // 2D Classic fallback path when 3D capture is absent
    registerSystem3DCaptureProvider(null);
    const res2d = composeSystemHandoutCanvas(actor, { isGM: true, ships: [{ id: "sh1", name: "Флагман", body: "pl1", color: "#e8c47a" }] });
    assert.equal(res2d.is3D, false);
    assert.ok(mockCtx.ops.includes("fillText"), "2D fallback renders schematic + cartouche");
  } finally {
    registerSystem3DCaptureProvider(null);
    globalThis.document = prevDoc;
  }
});

test("1B+1C HTML escaping, XSS rejection, and strict file/CSS invariants", () => {
  const xss = '<script>alert("xss")</script><img src=x onerror=1>';

  const popHtml = buildVoidFxPopoverHtml({
    isGM: true,
    state: { showFiringArcs: true, showManeuverArrows: true, selectedKind: "lance", selectedPalette: "ruby" },
    ships: [{ id: 's"1', name: xss }],
    bodies: [{ id: "b1", name: `Планета ${xss}` }]
  });
  assert.ok(!popHtml.includes("<script>"), "popover must escape ship/body names");
  assert.ok(!popHtml.includes("onerror=1>"), "popover must escape event attributes");
  assert.ok(popHtml.includes("&lt;script&gt;"));

  const meta = collectSystemCartoucheMeta({
    id: "xss-sys",
    name: xss,
    system: { sector: xss, starConfig: "single" },
    items: [
      { id: "st", type: "celestialBody", name: "Звезда", system: { bodyType: "star", starClass: "yellowDwarf" } },
      { id: "p", type: "celestialBody", name: xss, system: { bodyType: "planet", scouted: true } },
      { id: "r", type: "celestialBody", name: xss, system: { bodyType: "warpRift", scouted: true } }
    ]
  }, { isGM: true });

  const journalHtml = buildHandoutJournalPageHtml(meta, "javascript:alert(1)");
  assert.ok(!journalHtml.includes("<script>"), "journal page HTML must escape system/body/hazard names");
  assert.ok(!journalHtml.includes("javascript:alert"), "journal page HTML must reject javascript: image src");

  const dlgHtml = buildExportChoiceDialogHtml(meta, { is3D: true, isGM: true });
  assert.ok(!dlgHtml.includes("<script>"), "export dialog HTML must escape metadata");

  // Strict line-count & zero backdrop-filter / feGaussianBlur invariants across all owned files
  const ownedFiles = [
    "module/apps/sector/system3d/void-fx.mjs",
    "module/apps/sector/system3d/export-handout.mjs",
    "module/apps/sector/system-3d.mjs",
    "module/apps/sector/system3d/overlay-2d.mjs",
    "module/apps/sector/editor-wire/panel-system-actions.mjs",
    "module/apps/sector/editor-wire.mjs"
  ];
  for (const rel of ownedFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines < 1000, `${rel} must remain strictly < 1,000 lines (got ${lines})`);
    if (rel === "module/apps/sector/system3d/overlay-2d.mjs") {
      assert.ok(lines < 980, `overlay-2d.mjs must remain strictly < 980 lines (got ${lines})`);
    }
    assert.ok(!/backdrop-filter/i.test(src), `${rel} must not contain backdrop-filter`);
    assert.ok(!/feGaussianBlur/i.test(src), `${rel} must not contain SVG feGaussianBlur`);
  }
});
