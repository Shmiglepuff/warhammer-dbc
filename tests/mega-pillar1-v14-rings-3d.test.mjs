// tests/mega-pillar1-v14-rings-3d.test.mjs
// Комплексные юнит- и регрессионные тесты Pillar 1 (Foundry v14 Native Superpowers):
//   1. Dynamic Token Rings (module/apps/token-rings-v14.mjs)
//   2. 3D Elevation, High Ground (+10) & Foundry v14 Scene Levels (module/combat/elevation-3d.mjs + tactical-geometry.mjs)
//   3. v14 Region Template Sync in Attack Dialog (tactical-geometry-templates.mjs + attack-dialog-view/wire.mjs)

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  TOKEN_RING_PALETTE,
  TOKEN_RING_SETTING_KEY,
  resolveTokenRingState,
  applyTokenRingVisual,
  flashTokenRing,
  handleCombatVfxRingFlash,
  handleVoidCombatFxRingFlash,
  registerDynamicTokenRingSettings,
  refreshAllTokenRings,
  teardownDynamicTokenRings,
  initDynamicTokenRings
} from "../module/apps/token-rings-v14.mjs";

import {
  resolveSceneLevelElevation,
  extractTokenElevationMeters,
  compute3DDistanceMeters,
  resolveHighGroundMod,
  computeFallHeightBetweenLevels
} from "../module/combat/elevation-3d.mjs";

import {
  computeTokenDistanceMeters,
  computeTokenDistance,
  buildTacticalContext,
  formatTacticalTelemetryText,
  resolveCanvasTemplateTargets,
  extractTokenElevationMeters as reExportExtractElev,
  compute3DDistanceMeters as reExport3DDist,
  resolveHighGroundMod as reExportHighGround,
  computeFallHeightBetweenLevels as reExportFallHeight
} from "../module/combat/tactical-geometry.mjs";

import { calculateFallDamage } from "../module/combat/environment-hazards.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function withGlobals(overrides, fn) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = Object.prototype.hasOwnProperty.call(globalThis, key) ? globalThis[key] : Symbol.for("unset");
    globalThis[key] = overrides[key];
  }
  const restore = () => {
    for (const [key, val] of Object.entries(saved)) {
      if (val === Symbol.for("unset")) delete globalThis[key];
      else globalThis[key] = val;
    }
  };
  try {
    const out = fn();
    if (out && typeof out.then === "function") return out.finally(restore);
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

function makeMockRing({ enabled = true, throwOnCall = false } = {}) {
  const visualCalls = [];
  const flashCalls = [];
  return {
    enabled,
    visualCalls,
    flashCalls,
    configureVisuals(payload) {
      if (throwOnCall) throw new Error("Simulated ring failure");
      visualCalls.push(structuredClone(payload));
    },
    flashColor(color, opts) {
      if (throwOnCall) throw new Error("Simulated flash failure");
      flashCalls.push({ color, opts });
    }
  };
}

function makeToken({
  id = "tok1",
  name = "Гвардеец",
  x = 0,
  y = 0,
  elevation = 0,
  level = undefined,
  defeated = false,
  wounds = { value: 12, max: 12, critical: 0 },
  conditions = {},
  statuses = [],
  overwatch = false,
  actorType = "character",
  ring = null
} = {}) {
  const statusSet = new Set(statuses);
  const actor = {
    id: `act_${id}`,
    uuid: `Actor.act_${id}`,
    name,
    type: actorType,
    statuses: statusSet,
    effects: [],
    system: { wounds, conditions },
    flags: overwatch ? { "warhammer-dbc": { overwatch: { active: true, range: 30 } } } : {},
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; }
  };
  const doc = {
    id,
    uuid: `Scene.sc1.Token.${id}`,
    name,
    x,
    y,
    width: 1,
    height: 1,
    elevation,
    ...(level !== undefined ? { level } : {}),
    disposition: 1,
    actor
  };
  return {
    id,
    uuid: doc.uuid,
    name,
    x,
    y,
    center: { x: x + 50, y: y + 50 },
    defeated,
    document: doc,
    actor,
    ring
  };
}

// ═════════════════════════════════════════════════════════════════════════════
//  1. DYNAMIC TOKEN RINGS (FOUNDRY v14)
// ═════════════════════════════════════════════════════════════════════════════

test("P1.1 TOKEN_RING_PALETTE & resolveTokenRingState enforce strict priority (defeated > critical > bleeding > turn > overwatch > none)", () => {
  assert.equal(TOKEN_RING_SETTING_KEY, "enableDynamicTokenRings");
  assert.equal(TOKEN_RING_PALETTE.turn, 0xe6c15c);
  assert.equal(TOKEN_RING_PALETTE.critical, 0xd93636);
  assert.equal(TOKEN_RING_PALETTE.bleeding, 0xb52424);
  assert.equal(TOKEN_RING_PALETTE.overwatch, 0xf0a830);
  assert.equal(TOKEN_RING_PALETTE.warp, 0xa855f7);
  assert.equal(TOKEN_RING_PALETTE.shield, 0x4fd1ff);
  assert.equal(TOKEN_RING_PALETTE.voidShield, 0x3b82f6);
  assert.equal(TOKEN_RING_PALETTE.squad, 0x52e5a8);
  assert.equal(TOKEN_RING_PALETTE.defeated, 0x555b66);

  // Stacked states — highest priority wins at each peel step
  const tokAll = makeToken({
    id: "t1",
    defeated: true,
    wounds: { value: 0, max: 12, critical: 3 },
    conditions: { bleeding: true },
    overwatch: true
  });
  const sDefeated = resolveTokenRingState(tokAll, { activeCombatantTokenId: "t1" });
  assert.equal(sDefeated.key, "defeated");
  assert.equal(sDefeated.color, TOKEN_RING_PALETTE.defeated);
  assert.equal(sDefeated.pulse, false);

  // Critical via wounds.critical > 0
  tokAll.defeated = false;
  const sCrit = resolveTokenRingState(tokAll, { activeCombatantTokenId: "t1" });
  assert.equal(sCrit.key, "critical");
  assert.equal(sCrit.color, TOKEN_RING_PALETTE.critical);
  assert.equal(sCrit.pulse, true);

  // Critical via wounds.value <= 0 even with critical === 0
  tokAll.actor.system.wounds = { value: 0, max: 12, critical: 0 };
  assert.equal(resolveTokenRingState(tokAll, { activeCombatantTokenId: "t1" }).key, "critical");

  // Bleeding beats active turn & overwatch
  tokAll.actor.system.wounds = { value: 6, max: 12, critical: 0 };
  const sBleed = resolveTokenRingState(tokAll, { activeCombatantTokenId: "t1" });
  assert.equal(sBleed.key, "bleeding");
  assert.equal(sBleed.color, TOKEN_RING_PALETTE.bleeding);
  assert.equal(sBleed.pulse, true);

  // Active turn beats overwatch
  tokAll.actor.system.conditions.bleeding = false;
  const sTurn = resolveTokenRingState(tokAll, { activeCombatantTokenId: "t1" });
  assert.equal(sTurn.key, "turn");
  assert.equal(sTurn.color, TOKEN_RING_PALETTE.turn);
  assert.equal(sTurn.pulse, true);

  // Overwatch when not active turn
  const sOw = resolveTokenRingState(tokAll, { activeCombatantTokenId: "other" });
  assert.equal(sOw.key, "overwatch");
  assert.equal(sOw.color, TOKEN_RING_PALETTE.overwatch);
  assert.equal(sOw.pulse, false);

  // None when healthy and idle
  tokAll.actor.flags = {};
  const sNone = resolveTokenRingState(tokAll, { activeCombatantTokenId: "other" });
  assert.equal(sNone.key, "none");
  assert.equal(sNone.color, null);

  // Dead status on actor triggers defeated; vehicle with 0/0 wounds does NOT trigger critical
  const deadTok = makeToken({ id: "tDead", statuses: ["dead"] });
  assert.equal(resolveTokenRingState(deadTok).key, "defeated");
  const shipTok = makeToken({ id: "tShip", actorType: "ship", wounds: { value: 0, max: 0, critical: 0 } });
  assert.equal(resolveTokenRingState(shipTok).key, "none");
  assert.equal(resolveTokenRingState(null).key, "none");
});

test("P1.2 applyTokenRingVisual & flashTokenRing work with mock v14 token.ring, respect reduced-motion/setting, and stay v13/headless safe", () => {
  const ring = makeMockRing({ enabled: true });
  const tok = makeToken({ id: "r1", ring });
  const v13Tok = makeToken({ id: "v13", ring: null });
  const disabledTok = makeToken({ id: "dis", ring: makeMockRing({ enabled: false }) });
  const throwingTok = makeToken({ id: "err", ring: makeMockRing({ enabled: true, throwOnCall: true }) });

  let settingEnabled = true;
  let reducedMotion = false;

  withGlobals({
    Color: { from: (v) => ({ hex: v }) },
    TokenRing: {
      effects: { DISABLED: 0, ENABLED: 1, RING_PULSE: 2 },
      createSpikeEasing: (peak) => `spike(${peak})`
    },
    matchMedia: () => ({ matches: reducedMotion }),
    game: {
      settings: { get: (_ns, key) => (key === "enableDynamicTokenRings" ? settingEnabled : true) }
    }
  }, () => {
    // Active turn visual -> ENABLED | RING_PULSE (3)
    const turnState = resolveTokenRingState(tok, { activeCombatantTokenId: "r1" });
    assert.equal(applyTokenRingVisual(tok, turnState), true);
    assert.equal(ring.visualCalls.length, 1);
    assert.deepEqual(ring.visualCalls[0].ringColor, { hex: 0xe6c15c });
    assert.equal(ring.visualCalls[0].effects, 3);

    // Flash triggers flashColor with Color.from + spike easing
    assert.equal(flashTokenRing(tok, { color: TOKEN_RING_PALETTE.shield, duration: 800, kind: "pulse" }), true);
    assert.equal(ring.flashCalls.length, 1);
    assert.deepEqual(ring.flashCalls[0].color, { hex: 0x4fd1ff });
    assert.equal(ring.flashCalls[0].opts.duration, 800);
    assert.equal(ring.flashCalls[0].opts.easing, "spike(0.25)");

    // Reduced motion strips RING_PULSE (effects = 1) and suppresses flashColor
    reducedMotion = true;
    assert.equal(applyTokenRingVisual(tok, turnState), true);
    assert.equal(ring.visualCalls[1].effects, 1);
    assert.equal(flashTokenRing(tok, { color: TOKEN_RING_PALETTE.warp }), false);
    assert.equal(ring.flashCalls.length, 1);

    // Disabled client setting skips both visual and flash
    reducedMotion = false;
    settingEnabled = false;
    assert.equal(applyTokenRingVisual(tok, turnState), false);
    assert.equal(flashTokenRing(tok, { color: TOKEN_RING_PALETTE.warp }), false);
    assert.equal(ring.visualCalls.length, 2);
    assert.equal(ring.flashCalls.length, 1);

    // v13 / disabled ring / throwing ring NEVER throw
    settingEnabled = true;
    assert.equal(applyTokenRingVisual(v13Tok, turnState), false);
    assert.equal(applyTokenRingVisual(disabledTok, turnState), false);
    assert.equal(applyTokenRingVisual(throwingTok, turnState), false);
    assert.equal(flashTokenRing(v13Tok, { color: TOKEN_RING_PALETTE.warp }), false);
    assert.equal(flashTokenRing(disabledTok, { color: TOKEN_RING_PALETTE.warp }), false);
    assert.equal(flashTokenRing(throwingTok, { color: TOKEN_RING_PALETTE.warp }), false);
  });
});

test("P1.3 Dynamic Token Rings settings registration, VFX flashes, refreshAllTokenRings, and teardown lifecycle", () => {
  const registered = new Map();
  const ringA = makeMockRing({ enabled: true });
  const ringB = makeMockRing({ enabled: true });
  const tokA = makeToken({ id: "tA", ring: ringA });
  const tokB = makeToken({ id: "tB", ring: ringB, conditions: { bleeding: true } });

  let enabledFlag = true;
  const hooked = [];

  withGlobals({
    Color: { from: (v) => ({ hex: v }) },
    Hooks: { on: (name, fn) => hooked.push({ name, fn }) },
    game: {
      combat: { combatant: { tokenId: "tA" }, combatants: [] },
      settings: {
        settings: registered,
        register(ns, key, cfg) { registered.set(`${ns}.${key}`, cfg); },
        get(_ns, key) { return key === "enableDynamicTokenRings" ? enabledFlag : true; }
      }
    },
    canvas: {
      ready: true,
      tokens: { placeables: [tokA, tokB] }
    }
  }, () => {
    assert.equal(registerDynamicTokenRingSettings(), true);
    assert.equal(registered.has("warhammer-dbc.enableDynamicTokenRings"), true);
    assert.equal(registerDynamicTokenRingSettings(), false, "Setting registration must be idempotent");

    const updated = refreshAllTokenRings();
    assert.equal(updated, 2);
    assert.deepEqual(ringA.visualCalls.at(-1).ringColor, { hex: TOKEN_RING_PALETTE.turn });
    assert.deepEqual(ringB.visualCalls.at(-1).ringColor, { hex: TOKEN_RING_PALETTE.bleeding });

    // combatVfx shield & warp flashes + voidCombatFx voidShield & criticalHit flashes
    assert.equal(handleCombatVfxRingFlash({ kind: "shield", targetTokenId: "tA" }), true);
    assert.deepEqual(ringA.flashCalls.at(-1).color, { hex: TOKEN_RING_PALETTE.shield });

    assert.equal(handleCombatVfxRingFlash({ kind: "phenomena", casterTokenId: "tB" }), true);
    assert.deepEqual(ringB.flashCalls.at(-1).color, { hex: TOKEN_RING_PALETTE.warp });

    assert.equal(handleVoidCombatFxRingFlash({ kind: "voidShield", targetTokenId: "tA" }), true);
    assert.deepEqual(ringA.flashCalls.at(-1).color, { hex: TOKEN_RING_PALETTE.voidShield });

    assert.equal(handleVoidCombatFxRingFlash({ kind: "criticalHit", targetTokenId: "tB" }), true);
    assert.deepEqual(ringB.flashCalls.at(-1).color, { hex: TOKEN_RING_PALETTE.critical });

    // Turning setting off via onChange clears styled rings
    enabledFlag = false;
    registered.get("warhammer-dbc.enableDynamicTokenRings").onChange();
    assert.deepEqual(ringA.visualCalls.at(-1), {});
    assert.deepEqual(ringB.visualCalls.at(-1), {});

    // Teardown safe even when called twice
    teardownDynamicTokenRings();
    teardownDynamicTokenRings();

    // Hooks registration covers all required lifecycle hooks
    const firstInit = initDynamicTokenRings();
    if (firstInit) {
      const names = hooked.map(h => h.name);
      for (const expected of [
        "canvasReady", "updateCombat", "deleteCombat", "updateActor",
        "updateToken", "warhammer-dbc.combatVfx", "warhammer-dbc.voidCombatFx", "canvasTearDown"
      ]) {
        assert.ok(names.includes(expected), `Missing hook ${expected}`);
      }
      assert.equal(initDynamicTokenRings(), false, "initDynamicTokenRings must be idempotent");
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. 3D ELEVATION, HIGH GROUND (+10) & FOUNDRY v14 SCENE LEVELS
// ═════════════════════════════════════════════════════════════════════════════

test("P1.4 extractTokenElevationMeters, compute3DDistanceMeters, resolveHighGroundMod, and computeFallHeightBetweenLevels (incl. v14 scene.levels)", () => {
  // Verify re-exports on tactical-geometry.mjs
  assert.equal(reExportExtractElev, extractTokenElevationMeters);
  assert.equal(reExport3DDist, compute3DDistanceMeters);
  assert.equal(reExportHighGround, resolveHighGroundMod);
  assert.equal(reExportFallHeight, computeFallHeightBetweenLevels);

  // Mock Foundry v14 Scene with stacked Levels
  const levels = new Map([
    ["lvl-basement", { id: "lvl-basement", name: "Подвал", elevation: { bottom: -6, top: 0 } }],
    ["lvl-ground",   { id: "lvl-ground",   name: "Уровень 0", elevation: { bottom: 0, top: 6 } }],
    ["lvl-balcony",  { id: "lvl-balcony",  name: "Балкон", elevation: { bottom: 6, top: 12 } }],
    ["lvl-spire",    { id: "lvl-spire",    name: "Шпиль", elevation: { bottom: 14, top: 24 } }]
  ]);
  const v14Scene = { grid: { size: 100, distance: 2, units: "м" }, levels };

  assert.equal(resolveSceneLevelElevation("lvl-balcony", v14Scene).bottom, 6);

  const tGround = makeToken({ id: "g", x: 0, y: 0, elevation: 0, level: "lvl-ground" });
  const tBalconyDefault = makeToken({ id: "b", x: 300, y: 0, elevation: 0, level: "lvl-balcony" });
  const tBalconyCrate = makeToken({ id: "bc", x: 300, y: 0, elevation: 8, level: "lvl-balcony" });
  const tBasement = makeToken({ id: "bs", x: 0, y: 0, elevation: 0, level: "lvl-basement" });
  const tSpire = makeToken({ id: "sp", x: 400, y: 0, elevation: 14, level: "lvl-spire" });

  assert.equal(extractTokenElevationMeters(tGround, { scene: v14Scene }), 0);
  assert.equal(extractTokenElevationMeters(tBalconyDefault, { scene: v14Scene }), 6);
  assert.equal(extractTokenElevationMeters(tBalconyCrate, { scene: v14Scene }), 8);
  assert.equal(extractTokenElevationMeters(tBasement, { scene: v14Scene }), -6);

  // Unit conversion (ft -> m)
  const ftScene = { grid: { size: 100, distance: 5, units: "ft" }, levels: new Map([["up", { id: "up", elevation: { bottom: 20, top: 40 } }]]) };
  const tFt = makeToken({ id: "ft", elevation: 0, level: "up" });
  assert.equal(extractTokenElevationMeters(tFt, { units: "ft", scene: ftScene }), 6.1);

  // 3D distance math (3-4-5 triangle + 2D equality when elevation diff is 0 + 0.1m rounding)
  const d345 = compute3DDistanceMeters(3, 4, 0);
  assert.deepEqual(d345, { horizontalMeters: 3, verticalDeltaMeters: 4, distance3DMeters: 5, elevationDiffMeters: 4 });

  const dFlat = compute3DDistanceMeters(3.05, 0, 0);
  assert.equal(dFlat.distance3DMeters, 3.05);
  assert.equal(dFlat.verticalDeltaMeters, 0);

  const dRound = compute3DDistanceMeters(10, 2, 5);
  assert.equal(dRound.distance3DMeters, 10.4);
  assert.equal(dRound.elevationDiffMeters, -3);
  assert.equal(dRound.verticalDeltaMeters, 3);

  // High Ground (+10 when >= 2m above target)
  const hgActive = resolveHighGroundMod(tBalconyDefault, tGround, { scene: v14Scene });
  assert.equal(hgActive.active, true);
  assert.equal(hgActive.mod, 10);
  assert.equal(hgActive.deltaMeters, 6);
  assert.equal(hgActive.label, "Преимущество высоты (+10)");

  const hgBelow = resolveHighGroundMod(tGround, tBalconyDefault, { scene: v14Scene });
  assert.equal(hgBelow.active, false);
  assert.equal(hgBelow.mod, 0);
  assert.equal(hgBelow.deltaMeters, -6);

  const tSlight = makeToken({ id: "sl", elevation: 1.5 });
  assert.equal(resolveHighGroundMod(tSlight, tGround).active, false);
  const tExact2 = makeToken({ id: "ex2", elevation: 2 });
  assert.equal(resolveHighGroundMod(tExact2, tGround).active, true);

  // Fall height between v14 Levels & integration with calculateFallDamage
  const fallToGround = computeFallHeightBetweenLevels(tSpire, "lvl-ground", { scene: v14Scene });
  assert.equal(fallToGround.fromElevationMeters, 14);
  assert.equal(fallToGround.toElevationMeters, 0);
  assert.equal(fallToGround.fallHeightMeters, 14);
  assert.equal(fallToGround.isFall, true);

  const fallToBasement = computeFallHeightBetweenLevels(tBalconyCrate, levels.get("lvl-basement"), { scene: v14Scene });
  assert.equal(fallToBasement.fallHeightMeters, 14); // 8 - (-6) = 14m

  const noFallUp = computeFallHeightBetweenLevels(tGround, tSpire, { scene: v14Scene });
  assert.equal(noFallUp.fallHeightMeters, 0);
  assert.equal(noFallUp.isFall, false);

  const dmgPreview = calculateFallDamage({ heightM: fallToGround.fallHeightMeters, gravityG: 1, surface: "normal" });
  assert.equal(dmgPreview.effectiveHeight, 14);
  assert.equal(dmgPreview.damageFormula, "1d10+14");

  // computeTokenDistance & buildTacticalContext preserve 2D parity at elev=0 and add 3D/highGround
  const flatA = makeToken({ id: "fa", x: 0, y: 0, elevation: 0 });
  const flatB = makeToken({ id: "fb", x: 500, y: 0, elevation: 0 });
  const d2d = computeTokenDistance(flatA, flatB, { gridSize: 100, gridDistance: 2, units: "м" });
  assert.equal(d2d.distanceMeters, 10);
  assert.equal(d2d.distance3DMeters, d2d.distanceMeters);
  assert.equal(d2d.elevationDeltaMeters, 0);
  assert.equal(d2d.highGround.active, false);

  const ctx3d = buildTacticalContext({
    attackerToken: tBalconyCrate, // (350, 50), elev 8m
    targetToken: tGround,         // (50, 50),  elev 0m -> horiz 6m, dz 8m -> 3D 10m!
    weaponRangeMeters: 20,
    allTokens: [tBalconyCrate, tGround],
    walls: [],
    scene: v14Scene,
    grid: { gridSize: 100, gridDistance: 2, units: "м" }
  });
  assert.equal(ctx3d.distanceMeters, 6);
  assert.equal(ctx3d.distance3DMeters, 10);
  assert.equal(ctx3d.elevationDeltaMeters, 8);
  assert.equal(ctx3d.highGround.active, true);
  assert.equal(ctx3d.highGround.mod, 10);
  assert.equal(ctx3d.rangeBand.band, "short");

  const tele = formatTacticalTelemetryText({
    rangeBand: ctx3d.rangeBand,
    distMeters: ctx3d.distanceMeters,
    dist3DMeters: ctx3d.distance3DMeters,
    elevationDeltaMeters: ctx3d.elevationDeltaMeters,
    highGround: ctx3d.highGround
  });
  assert.ok(tele.includes("10 м (3D)"), `Expected 3D distance in telemetry, got: ${tele}`);
  assert.ok(tele.includes("Высота +8 м (+10)"), `Expected High Ground badge in telemetry, got: ${tele}`);
  assert.equal(computeTokenDistanceMeters(flatA, flatB, { gridSize: 100, gridDistance: 2, units: "м" }), 10);
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. v14 REGION TEMPLATE SYNC IN ATTACK DIALOG
// ═════════════════════════════════════════════════════════════════════════════

test("P1.5 resolveCanvasTemplateTargets prioritizes v14 canvas.regions.placeables (circle, cone, line) over legacy templates", () => {
  // Grid: 100 px = 2 m -> 50 px/m.
  const tCenter = makeToken({ id: "c1", name: "Культист Центр", x: 450, y: 450 }); // center (500, 500)
  const tNear = makeToken({ id: "c2", name: "Культист Рядом", x: 600, y: 450 });   // center (650, 500) -> 150px = 3m East
  const tFar = makeToken({ id: "c3", name: "Далёкий", x: 1000, y: 450 });          // center (1050, 500) -> 550px = 11m East

  // Persistent tactical cover circle (must NOT be selected as an attack template!)
  const coverRegion = {
    document: {
      id: "reg-cover",
      behaviors: [{ type: "tacticalCover", disabled: false }],
      shapes: [{ type: "circle", x: 1050, y: 500, radius: 300 }]
    }
  };
  // Another user's circle Region
  const otherRegion = {
    document: {
      id: "reg-other",
      author: { id: "player2" },
      shapes: [{ type: "circle", x: 1050, y: 500, radius: 100 }]
    }
  };
  // Current user's smart-template Circle Region (radius 200px = 4m around 500,500)
  const ownSmartCircle = {
    document: {
      id: "reg-own",
      author: { id: "player1" },
      flags: { "warhammer-dbc": { smartTemplate: true } },
      shapes: [{ type: "circle", x: 500, y: 500, radius: 200 }]
    }
  };
  // Legacy MeasuredTemplate sitting somewhere else (should lose to v14 Region)
  const legacyTpl = {
    document: { t: "circle", x: 1050, y: 500, distance: 4, author: { id: "player1" } }
  };

  withGlobals({
    game: { user: { id: "player1", isGM: false, targets: new Set() } },
    canvas: {
      ready: true,
      dimensions: { size: 100, distance: 2, units: "м" },
      scene: { grid: { size: 100, distance: 2, units: "м" } },
      tokens: { placeables: [tCenter, tNear, tFar] },
      regions: { placeables: [coverRegion, otherRegion, ownSmartCircle] },
      templates: { placeables: [legacyTpl] }
    }
  }, () => {
    const resCircle = resolveCanvasTemplateTargets();
    assert.equal(resCircle.source, "region");
    assert.equal(resCircle.shape.type, "circle");
    assert.equal(resCircle.shape.radiusMeters, 4);
    assert.deepEqual(resCircle.matches.map(m => m.id), ["c1", "c2"]);
  });

  // v14 Region Cone shape (pointing East 0°, 30° angle, radius 300px = 6m from 450,500)
  const coneRegion = {
    document: {
      id: "reg-cone",
      ownership: { player1: 3 },
      shapes: [{ type: "cone", x: 450, y: 500, radius: 300, angle: 30, rotation: 0 }]
    }
  };
  withGlobals({
    game: { user: { id: "player1", isGM: false, targets: new Set() } },
    canvas: {
      ready: true,
      dimensions: { size: 100, distance: 2, units: "м" },
      scene: { grid: { size: 100, distance: 2, units: "м" } },
      tokens: { placeables: [tCenter, tNear, tFar] },
      regions: { placeables: [coverRegion, coneRegion] },
      templates: { placeables: [] }
    }
  }, () => {
    const resCone = resolveCanvasTemplateTargets();
    assert.equal(resCone.source, "region");
    assert.equal(resCone.shape.type, "cone");
    assert.equal(resCone.shape.distanceMeters, 6);
    assert.equal(resCone.shape.angleDeg, 30);
    assert.deepEqual(resCone.matches.map(m => m.id), ["c1", "c2"]);
  });

  // Fallback to legacy MeasuredTemplate when only persistent cover Region exists
  withGlobals({
    game: { user: { id: "player1", isGM: false, targets: new Set() } },
    canvas: {
      ready: true,
      dimensions: { size: 100, distance: 2, units: "м" },
      scene: { grid: { size: 100, distance: 2, units: "м" } },
      tokens: { placeables: [tCenter, tNear, tFar] },
      regions: { placeables: [coverRegion] },
      templates: { placeables: [legacyTpl] }
    }
  }, () => {
    const resLegacy = resolveCanvasTemplateTargets();
    assert.equal(resLegacy.source, "measured");
    assert.deepEqual(resLegacy.matches.map(m => m.id), ["c3"]);
  });
});

test("P1.6 Attack Dialog High Ground (+10) & v14 Region tooltip + Pillar 1 architectural invariants", () => {
  const viewSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/attack-dialog-view.mjs"), "utf8");
  const wireSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/attack-dialog-wire.mjs"), "utf8");
  const ringsSrc = fs.readFileSync(path.join(ROOT, "module/apps/token-rings-v14.mjs"), "utf8");
  const elevSrc = fs.readFileSync(path.join(ROOT, "module/combat/elevation-3d.mjs"), "utf8");
  const geoSrc = fs.readFileSync(path.join(ROOT, "module/combat/tactical-geometry.mjs"), "utf8");
  const tplSrc = fs.readFileSync(path.join(ROOT, "module/combat/tactical-geometry-templates.mjs"), "utf8");

  // Required UI elements & tooltip
  assert.ok(viewSrc.includes("активный шаблон Region (v14) / MeasuredTemplate или виртуальный Взрыв/Конус"));
  assert.ok(viewSrc.includes('id="atk-highground"'));
  assert.ok(viewSrc.includes('class="atk-mod-cb"'));
  assert.ok(wireSrc.includes("#atk-highground"));
  assert.ok(wireSrc.includes("computeTokenDistance("));

  // Setting registration literal check
  assert.ok(ringsSrc.includes('game.settings.register("warhammer-dbc", "enableDynamicTokenRings"'));

  // Line limits
  const lineBudgets = [
    ["module/apps/token-rings-v14.mjs", ringsSrc, 520],
    ["module/combat/elevation-3d.mjs", elevSrc, 420],
    ["module/combat/tactical-geometry.mjs", geoSrc, 550],
    ["module/combat/tactical-geometry-templates.mjs", tplSrc, 660],
    ["module/sheets/character/attack-dialog-view.mjs", viewSrc, 800],
    ["module/sheets/character/attack-dialog-wire.mjs", wireSrc, 800]
  ];
  for (const [rel, src, maxLines] of lineBudgets) {
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `${rel} exceeded line budget: ${lines} > ${maxLines}`);
    assert.ok(!/backdrop-filter/i.test(src), `${rel} must not use backdrop-filter`);
    const regexLiterals = src.match(/\/(?:\\.|[^/\\\r\n])+\/[dgimsuvy]*/g) || [];
    for (const rx of regexLiterals) {
      if (/[\u0400-\u04FF]/.test(rx)) {
        assert.ok(!/\\[bwBW]/.test(rx), `Cyrillic regex with \\b/\\w in ${rel}: ${rx}`);
      }
    }
  }

  // Strict L3 boundary on elevation-3d.mjs (never import from apps/, sheets/, boot/, seed/)
  assert.ok(!/\.\.\/(?:apps|sheets|boot|seed)\//.test(elevSrc), "elevation-3d.mjs must stay strict L3 combat/");
});
