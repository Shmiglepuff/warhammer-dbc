// tests/perf-and-checkup.test.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  ADVERSARIAL CODE CHECKUP & PERFORMANCE REGRESSION SUITE (ALL 21 MODULES)
//  Covers:
//   1. Idempotent setting & hook registration (pre-registered boot/init.mjs + double calls)
//   2. Lazy CSS bundle wiring for gm-swarm, combat-telemetry, xp-advisor, body-paperdoll
//   3. Security, GM/owner gating, relay anti-spoofing, and XSS hygiene
//   4. Memory, listener, PIXI texture/ticker, and singleton cleanup
//   5. Foundry v14 compatibility & edge-case crash fixes across all 21 feature modules
// ═════════════════════════════════════════════════════════════════════════════

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  placeSmartTemplate,
  collectTargetsInRegionOrTemplate,
  extractTemplateSpecFromWeapon
} from "../module/apps/smart-templates.mjs";
import {
  GroupSavesDialog,
  openGroupSaveDialog,
  runGroupSave,
  applyGroupSaveFailure
} from "../module/apps/group-saves.mjs";
import {
  registerVoidTacticalGridSettings,
  initVoidTacticalGrid,
  refreshVoidTacticalGrid,
  teardownVoidTacticalGrid
} from "../module/apps/void-tactical-grid.mjs";
import {
  registerCombatVfxSettings,
  initCombatVfx,
  playWeaponTracer,
  refreshOverwatchCones,
  clearOverwatchCones,
  teardownCombatVfx,
  getActiveCombatVfxCount
} from "../module/apps/combat-vfx.mjs";
import { registerSquadCohesion } from "../module/apps/squad-cohesion.mjs";
import {
  collectCombatantRowState,
  buildCombatantRowExtrasHtml,
  bindCombatantRowHandlers
} from "../module/combat/tracker-v2-rows.mjs";
import {
  GmSwarmDialog,
  openGmSwarmDialog,
  executeSwarmVolley
} from "../module/apps/gm-swarm.mjs";
import {
  CombatTelemetryApp,
  openCombatTelemetry,
  registerCombatTelemetry
} from "../module/apps/combat-telemetry.mjs";
import {
  XpAdvisorApp,
  openXpAdvisor
} from "../module/apps/xp-advisor.mjs";
import {
  parseDamageTag,
  executeDamageTag,
  registerRuleEnrichers
} from "../module/apps/rule-enrichers.mjs";
import {
  BodyPaperdollApp,
  openBodyPaperdoll
} from "../module/apps/body-paperdoll.mjs";
import {
  registerOnboardingSettings,
  startOnboardingTour,
  closeOnboardingTour,
  _resetOnboardingRuntimeForTests
} from "../module/apps/onboarding-tour.mjs";
import {
  registerDynamicTokenRingSettings,
  initDynamicTokenRings,
  resolveTokenRingState,
  applyTokenRingVisual,
  flashTokenRing,
  refreshAllTokenRings,
  teardownDynamicTokenRings
} from "../module/apps/token-rings-v14.mjs";
import {
  resolveSceneLevelElevation,
  extractTokenElevationMeters
} from "../module/combat/elevation-3d.mjs";
import {
  registerWarpVoyage,
  applyWarpVoyageToShip
} from "../module/apps/warp-voyage.mjs";
import {
  registerLootAcquisition,
  LootAcquisitionApp
} from "../module/apps/loot-acquisition.mjs";
import {
  PartyAuspexApp,
  runSecretPartyRoll
} from "../module/apps/party-auspex.mjs";
import { spawnForgedNpc } from "../module/apps/npc-forge.mjs";
import {
  initHotbarMacrosV2,
  _resetHotbarMacrosV2Guard,
  runHotbarItemMacroV2,
  createWarhammerQuickMacro
} from "../module/apps/hotbar-macros-v2.mjs";
import {
  exportShipOrVehiclePdf,
  buildShipPrintHtmlBody,
  buildVehiclePrintHtmlBody
} from "../module/apps/ship-vehicle-pdf-export.mjs";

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

// ═════════════════════════════════════════════════════════════════════════════
//  1. IDEMPOTENT SETTING & HOOK REGISTRATION (O2 LAZY BOOT COMPATIBILITY)
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 1: All 8 setting-bearing modules keep literal warhammer-dbc keys and skip pre-registered settings", () => {
  const expectedSettings = [
    ["module/apps/squad-cohesion.mjs", "squadModeState", registerSquadCohesion],
    ["module/apps/void-tactical-grid.mjs", "enableVoidTacticalGrid", registerVoidTacticalGridSettings],
    ["module/apps/combat-vfx.mjs", "enableCombatVfx", registerCombatVfxSettings],
    ["module/apps/combat-vfx.mjs", "enableOverwatchOverlay", registerCombatVfxSettings],
    ["module/apps/combat-telemetry.mjs", "combatTelemetryHistory", registerCombatTelemetry],
    ["module/apps/onboarding-tour.mjs", "onboardingCompleted", registerOnboardingSettings],
    ["module/apps/token-rings-v14.mjs", "enableDynamicTokenRings", registerDynamicTokenRingSettings],
    ["module/apps/warp-voyage.mjs", "warpVoyageHistory", registerWarpVoyage],
    ["module/apps/loot-acquisition.mjs", "partyLootStash", registerLootAcquisition]
  ];

  // Static check: literal registration + .has() guard
  for (const [rel, key] of expectedSettings) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(
      src.includes(`settings.register("warhammer-dbc", "${key}"`),
      `${rel} must contain literal settings.register("warhammer-dbc", "${key}")`
    );
    assert.ok(
      src.includes(`"warhammer-dbc.${key}"`),
      `${rel} must guard with settings.has("warhammer-dbc.${key}")`
    );
  }

  // Runtime check: simulate boot/init.mjs already registering all settings
  const preRegistered = new Map(expectedSettings.map(([, k]) => [`warhammer-dbc.${k}`, { default: true }]));
  let registerCalls = 0;

  withGlobals({
    game: {
      settings: {
        settings: preRegistered,
        register() { registerCalls++; throw new Error("Must NOT re-register pre-existing setting!"); },
        get(_ns, k) { return preRegistered.get(`warhammer-dbc.${k}`)?.default; }
      }
    },
    Hooks: { on() { return 1; }, once() { return 1; } }
  }, () => {
    const fns = new Set(expectedSettings.map(([, , fn]) => fn));
    for (const fn of fns) {
      fn();
      fn();
    }
    assert.equal(registerCalls, 0, "Zero settings.register calls when settings already exist in game.settings.settings");
  });
});

test("Checkup 2: Double-calling init/register functions never duplicates hooks, enrichers, or document listeners", () => {
  const hookCounts = new Map();
  const enrichers = [];
  const docListeners = [];

  _resetHotbarMacrosV2Guard();

  withGlobals({
    CONFIG: { TextEditor: { enrichers } },
    document: {
      addEventListener(type, fn) { docListeners.push({ type, fn }); }
    },
    Hooks: {
      on(name, fn) { hookCounts.set(name, (hookCounts.get(name) || 0) + 1); return fn; },
      once(name, fn) { hookCounts.set(`once:${name}`, (hookCounts.get(`once:${name}`) || 0) + 1); return fn; }
    },
    game: {
      settings: { settings: new Map(), register() {}, get() { return true; } },
      warhammerDBC: {}
    }
  }, () => {
    // Hotbar V2 double call
    assert.equal(initHotbarMacrosV2(), true);
    assert.equal(initHotbarMacrosV2(), false);
    assert.equal(hookCounts.get("hotbarDrop"), 1, "hotbarDrop must be bound exactly once");

    // Rule enrichers double call
    registerRuleEnrichers();
    registerRuleEnrichers();
    assert.equal(enrichers.length, 1, "CONFIG.TextEditor.enrichers entry must not duplicate");
    assert.equal(docListeners.filter(l => l.type === "click").length, 1, "document click listener must not duplicate");

    // Void grid / Combat VFX / Dynamic Token Rings double call
    initVoidTacticalGrid();
    const afterGrid = hookCounts.get("canvasTearDown") || 0;
    initVoidTacticalGrid();
    assert.equal(hookCounts.get("canvasTearDown") || 0, afterGrid);

    initCombatVfx();
    const afterVfx = hookCounts.get("warhammer-dbc.combatVfx") || 0;
    initCombatVfx();
    assert.equal(hookCounts.get("warhammer-dbc.combatVfx") || 0, afterVfx);

    const firstRings = initDynamicTokenRings();
    const afterRings = hookCounts.get("updateCombatant") || 0;
    assert.equal(initDynamicTokenRings(), false);
    assert.equal(hookCounts.get("updateCombatant") || 0, afterRings);
    if (firstRings) {
      assert.ok((hookCounts.get("updateCombatant") || 0) >= 1, "updateCombatant hook registered for v14 rings");
      assert.ok((hookCounts.get("createActiveEffect") || 0) >= 1, "createActiveEffect hook registered for v14 rings");
    }

    // Combat telemetry double call
    registerCombatTelemetry();
    const ctCount = hookCounts.get("deleteCombat") || 0;
    registerCombatTelemetry();
    assert.equal(hookCounts.get("deleteCombat") || 0, ctCount);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. LAZY CSS WIRING FOR GM-SWARM, COMBAT-TELEMETRY, XP-ADVISOR, BODY-PAPERDOLL
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 3: gm-swarm, combat-telemetry, xp-advisor, and body-paperdoll wire ensureStyle lazy CSS bundles", async () => {
  const targets = [
    ["module/apps/gm-swarm.mjs", "gm-swarm"],
    ["module/apps/combat-telemetry.mjs", "combat-telemetry"],
    ["module/apps/xp-advisor.mjs", "xp-advisor"],
    ["module/apps/body-paperdoll.mjs", "body-paperdoll"]
  ];
  for (const [rel, bundle] of targets) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.match(src, /import\s*\{\s*ensureStyle\s*\}\s*from\s*["']\.\.\/helpers\/lazy-css\.mjs["']/, `${rel} must import ensureStyle`);
    assert.ok(src.includes(`ensureStyle("${bundle}")`), `${rel} must call ensureStyle("${bundle}")`);
  }

  // Runtime check: mock lazy CSS active mode (--wh-lazy-css: 1) and verify <link data-wh-lazy-css="..."> injection
  const injectedKeys = new Set();
  const mockHead = {
    children: [],
    querySelector(sel) {
      const m = /data-wh-lazy-css="([^"]+)"/.exec(sel);
      return m && injectedKeys.has(m[1]) ? { dataset: { whLazyCss: m[1] }, isConnected: true } : null;
    },
    querySelectorAll() { return []; },
    insertBefore(el) { if (el?.dataset?.whLazyCss) injectedKeys.add(el.dataset.whLazyCss); },
    appendChild(el) { if (el?.dataset?.whLazyCss) injectedKeys.add(el.dataset.whLazyCss); }
  };
  const makeLink = (tag) => {
    const listeners = {};
    const node = {
      tagName: tag.toUpperCase(),
      dataset: {},
      sheet: { cssRules: [] },
      isConnected: true,
      addEventListener(ev, fn) { listeners[ev] = fn; },
      remove() { this.isConnected = false; }
    };
    return node;
  };
  const dummyActor = { id: "act-css", uuid: "Actor.act-css", name: "Боец", type: "character", isOwner: true, items: [], system: {} };

  await withGlobals({
    document: {
      readyState: "complete",
      head: mockHead,
      documentElement: {},
      styleSheets: [],
      createElement: makeLink
    },
    getComputedStyle: () => ({ getPropertyValue: (p) => (p === "--wh-lazy-css" ? "1" : "") }),
    game: {
      user: { isGM: true, character: dummyActor, targets: new Set() },
      actors: { get: () => dummyActor, contents: [dummyActor] },
      settings: { get: () => ({ active: null, history: [] }) }
    },
    canvas: { tokens: { controlled: [] } }
  }, async () => {
    openGmSwarmDialog();
    openCombatTelemetry();
    openXpAdvisor(dummyActor);
    openBodyPaperdoll(dummyActor);
    await new Promise(r => setTimeout(r, 10));
    for (const [, bundle] of targets) {
      assert.ok(injectedKeys.has(bundle), `Lazy CSS bundle "${bundle}" must be requested on open`);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. SECURITY & PERMISSION GATING REGRESSIONS
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 4: Group Saves & Party Auspex enforce GM gates for non-GM players", async () => {
  const warns = [];
  const posted = [];
  const enemy = { id: "e1", name: "Враг", isOwner: false, system: { characteristics: { wp: { total: 55 } } } };
  const ownPc = { id: "p1", name: "Свой", isOwner: true, system: { characteristics: { wp: { total: 40 } } } };

  await withGlobals({
    game: { user: { id: "player1", isGM: false }, users: [{ id: "player1", isGM: false }] },
    ui: { notifications: { warn: (m) => warns.push(m) } },
    ChatMessage: { create: async (d) => { posted.push(d); return d; } }
  }, async () => {
    // Non-GM blocked from openGroupSaveDialog
    assert.equal(openGroupSaveDialog({ actors: [enemy] }), null);
    assert.ok(warns.length >= 1);

    // Non-GM calling runGroupSave filters out unowned enemy actors
    const gsRes = await runGroupSave({ actors: [enemy, ownPc], presetKey: "fear", rollFn: () => 25, postChat: false });
    assert.equal(gsRes.total, 1);
    assert.equal(gsRes.results[0].actorId, "p1");

    // Non-GM blocked from runSecretPartyRoll
    const secRes = await runSecretPartyRoll({ actors: [enemy, ownPc], presetKey: "awareness", rollFn: () => 10, postChat: true });
    assert.equal(secRes.ok, false);
    assert.equal(secRes.reason, "gm-only");
    assert.equal(posted.length, 0, "Non-GM secret roll must NOT post any chat message");
  });
});

test("Checkup 5: Loot Acquisition blocks non-GM grant on failed roll; Body Paperdoll blocks non-owner heal; Hotbar V2 blocks unowned token hijack & MACRO_SCRIPT", async () => {
  const warns = [];
  let createdItems = 0;
  let chatPosts = 0;

  const myActor = {
    id: "pc1", name: "Мой Герой", type: "character", isOwner: true,
    items: [{ id: "w-my", name: "Лазган", type: "weapon", sheet: { render() {} } }],
    createEmbeddedDocuments: async () => { createdItems++; return []; }
  };
  const enemyActor = {
    id: "npc1", name: "Враг", type: "character", isOwner: false,
    items: [{ id: "w-en", name: "Лазган", type: "weapon", sheet: { render() {} } }],
    system: { characteristics: { int: { total: 40 } } }
  };

  await withGlobals({
    game: {
      user: { id: "pl1", isGM: false, character: myActor, can: (perm) => perm !== "MACRO_SCRIPT" },
      actors: { get: (id) => (id === "pc1" ? myActor : enemyActor) },
      macros: []
    },
    canvas: { tokens: { controlled: [{ actor: enemyActor }] } },
    ui: { notifications: { warn: (m) => warns.push(m), info: () => {} } },
    Roll: class { async evaluate() { return { total: 20 }; } },
    ChatMessage: { create: async () => { chatPosts++; } },
    Macro: { create: async () => { throw new Error("Should not create macro without MACRO_SCRIPT"); } }
  }, async () => {
    // 1. LootAcquisitionApp._grantAcquiredItem refuses non-GM on failed roll
    const laq = new LootAcquisitionApp();
    laq._lastRoll = {
      actorId: "pc1", itemName: "Болтер", itemType: "weapon",
      evalResult: { success: false }, calc: { threshold: 30 }, roll: 95, granted: false
    };
    await laq._grantAcquiredItem();
    assert.equal(createdItems, 0, "Failed Acquisition must NOT grant item to non-GM");

    // 2. BodyPaperdollApp._openHealingOrMedicae refuses non-owner
    const bp = new BodyPaperdollApp(enemyActor);
    await bp._openHealingOrMedicae(enemyActor, { label: "Торс" });
    assert.equal(chatPosts, 0, "Non-owner must NOT roll Medicae for enemy actor");

    // 3. Hotbar V2 does not hijack unowned controlled enemy token's matching weapon
    const res = await runHotbarItemMacroV2({ itemName: "Лазган", itemType: "weapon", actorId: "pc1" });
    assert.equal(res.actor.id, "pc1", "Must resolve player's own actor, NOT unowned controlled enemy");

    // 4. createWarhammerQuickMacro checks MACRO_SCRIPT permission
    const mac = await createWarhammerQuickMacro("warp_voyage");
    assert.equal(mac, null, "Must return null when user lacks MACRO_SCRIPT permission");
    assert.ok(warns.length >= 3);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. MEMORY, LISTENER, PIXI TEXTURE/TICKER & SINGLETON CLEANUP
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 6: AppV2 dialogs clean up singletons, AbortControllers, and debounced hooks on _onClose()", async () => {
  // 1. GroupSavesDialog clears stale Scene 1 tokens on _onClose()
  const tokScene1 = { id: "s1", document: { id: "s1", uuid: "Scene.1.Token.s1" }, actor: { id: "a1", name: "Сцена 1" } };
  const tokScene2 = { id: "s2", document: { id: "s2", uuid: "Scene.2.Token.s2" }, actor: { id: "a2", name: "Сцена 2" } };
  let activeTokens = [tokScene1];

  withGlobals({
    game: { user: { isGM: true, targets: new Set() } },
    canvas: { tokens: { get controlled() { return activeTokens; } } }
  }, () => {
    const dlg1 = openGroupSaveDialog();
    assert.equal(dlg1._participants.length, 1);
    assert.equal(dlg1._participants[0].name, "Сцена 1");
    dlg1._onClose();
    assert.equal(dlg1._participants.length, 0, "Closing GroupSavesDialog must clear stale participants");

    activeTokens = [tokScene2];
    const dlg2 = openGroupSaveDialog();
    assert.notEqual(dlg2, dlg1, "Closed singleton must be recreated cleanly");
    assert.equal(dlg2._participants[0].name, "Сцена 2", "Re-opening on Scene 2 must pick up Scene 2 tokens");
    dlg2._onClose();
  });

  // 2. XpAdvisorApp releases actor & removes itself from _instances on _onClose()
  const pc = { id: "xp-pc", uuid: "Actor.xp-pc", name: "Инквизитор", type: "character", isOwner: true, items: [], system: {} };
  const xpa1 = openXpAdvisor(pc);
  xpa1._onClose();
  assert.equal(xpa1.actor, null, "XpAdvisorApp must clear actor ref on close");
  const xpa2 = openXpAdvisor(pc);
  assert.notEqual(xpa2, xpa1, "Closed XpAdvisorApp must be evicted from _instances Map");
  xpa2._onClose();

  // 3. PartyAuspexApp debounces updateActor storms and clears timers/hooks on _onClose()
  const hooks = new Map();
  let offCalls = 0;
  let renderCalls = 0;
  await withGlobals({
    Hooks: {
      on(ev, fn) { hooks.set(ev, fn); return `${ev}-id`; },
      off() { offCalls++; }
    }
  }, async () => {
    const app = new PartyAuspexApp();
    app.rendered = true;
    app.render = () => { renderCalls++; };
    app._bindLiveHooks();

    // Non-character actor updates ignored; burst of character updates coalesces into 1 debounced render
    hooks.get("updateActor")({ type: "ship" });
    hooks.get("updateActor")({ type: "character" });
    hooks.get("updateActor")({ type: "character" });
    hooks.get("updateActor")({ type: "character" });
    assert.equal(renderCalls, 0, "Debounced render must not fire synchronously on burst");
    await new Promise(r => setTimeout(r, 110));
    assert.equal(renderCalls, 1, "Burst of 3 character updates must coalesce into 1 render");

    // Pending timer cancelled on _onClose
    hooks.get("updateActor")({ type: "character" });
    app._onClose();
    assert.equal(offCalls, 4, "All 4 live hooks must be unregistered on _onClose");
    await new Promise(r => setTimeout(r, 110));
    assert.equal(renderCalls, 1, "Cancelled debounce timer must NOT render after close");
  });

  // 4. GmSwarmDialog & CombatTelemetryApp & BodyPaperdollApp expose _onClose abort cleanup
  const sw = new GmSwarmDialog();
  sw._abort = new AbortController();
  sw._onClose();
  assert.equal(sw._abort, null);

  const ct = new CombatTelemetryApp();
  ct._abort = new AbortController();
  ct._onClose();
  assert.equal(ct._abort, null);
});

test("Checkup 7: PIXI GPU texture disposal, active VFX ticker cap, and onboarding post-close guard", () => {
  const destroyArgs = [];
  const tickerFns = new Set();
  class MockContainer {
    constructor() { this.children = []; this.position = { set() {} }; this.destroyed = false; }
    addChild(...kids) { this.children.push(...kids); kids.forEach(k => { k.parent = this; }); }
    removeChild(k) { this.children = this.children.filter(c => c !== k); }
    destroy(opts) { this.destroyed = true; destroyArgs.push(opts); }
  }
  class MockGraphics {
    lineStyle() { return this; } beginFill() { return this; } endFill() { return this; }
    moveTo() { return this; } lineTo() { return this; } arc() { return this; }
    drawCircle() { return this; } drawRoundedRect() { return this; } closePath() { return this; }
    beginHole() { return this; } endHole() { return this; } clear() { return this; }
  }
  class MockText {
    constructor(t) { this.text = t; this.width = 40; this.height = 14; this.anchor = { set() {} }; this.position = { set() {} }; }
  }
  const parent = new MockContainer();

  withGlobals({
    PIXI: { Container: MockContainer, Graphics: MockGraphics, Text: MockText },
    matchMedia: () => ({ matches: false }),
    game: { settings: { get: () => true } },
    canvas: {
      ready: true,
      controls: parent,
      app: { ticker: { add: (fn) => tickerFns.add(fn), remove: (fn) => tickerFns.delete(fn) } },
      dimensions: { size: 100, distance: 1 },
      scene: { grid: { units: "ПЕ" } },
      tokens: {
        controlled: [{
          id: "sh1", visible: true, w: 100, h: 100, center: { x: 200, y: 200 }, document: { rotation: 0 },
          actor: {
            id: "s1", type: "ship", name: "Линкор",
            system: { shipType: "cruiser", chars: { speed: 5 } },
            // Extreme range 99999 tests dashed-arc DoS cap!
            items: [{ id: "w1", type: "component", name: "Дальний Лэнс", system: { kind: "weapon", weapon: { arc: "prow", wType: "lance", range: 99999 } } }]
          }
        }],
        placeables: [{
          id: "ow1", visible: true, w: 100, h: 100, center: { x: 400, y: 400 }, document: { rotation: 0 },
          actor: { id: "aow", type: "character", flags: { "warhammer-dbc": { overwatch: { active: true, weaponName: "Болтер" } } }, items: [] }
        }]
      }
    }
  }, () => {
    // Void grid destroys with texture: true and handles extreme range without hang
    refreshVoidTacticalGrid();
    teardownVoidTacticalGrid();
    assert.ok(destroyArgs.some(o => o?.children === true && o?.texture === true), "Void grid teardown must free PIXI.Text textures");

    // Overwatch destroys with texture: true
    destroyArgs.length = 0;
    refreshOverwatchCones();
    clearOverwatchCones();
    assert.ok(destroyArgs.some(o => o?.children === true && o?.texture === true), "Overwatch teardown must free PIXI.Text textures");

    // Active VFX animations are capped at 32 even under spam
    for (let i = 0; i < 45; i++) {
      playWeaponTracer({ x: 0, y: 0 }, { x: 300, y: 300 });
    }
    assert.ok(getActiveCombatVfxCount() <= 32, `Active VFX count must be capped <= 32 (got ${getActiveCombatVfxCount()})`);
    assert.equal(tickerFns.size, getActiveCombatVfxCount());
    teardownCombatVfx();
    assert.equal(getActiveCombatVfxCount(), 0);
    assert.equal(tickerFns.size, 0);
  });

  // Onboarding tour post-close calls must be safe no-ops
  _resetOnboardingRuntimeForTests();
  const makeEl = () => ({
    className: "", style: {}, dataset: {}, innerHTML: "",
    classList: { add() {}, remove() {} },
    setAttribute() {}, appendChild() {}, remove() {},
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 })
  });
  withGlobals({
    document: { body: makeEl(), createElement: makeEl, getElementById: () => null, querySelector: () => null },
    addEventListener: () => {},
    removeEventListener: () => {}
  }, () => {
    const tour = startOnboardingTour({ force: true });
    assert.ok(tour);
    assert.equal(tour.index, 0);
    tour.close({ markCompleted: false });
    tour.next();
    tour.prev();
    assert.equal(tour.index, 0, "tour.next()/prev() after close() must be a no-op");
  });
  closeOnboardingTour({ markCompleted: false });
});

// ═════════════════════════════════════════════════════════════════════════════
//  5. FOUNDRY v14 COMPATIBILITY & REAL EDGE-CASE BUG REGRESSIONS
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 8: v14 elevation Level objects, v14 token ring destroyed/isDefeated guards, and smart-template fallback", async () => {
  // 1. elevation-3d handles Foundry v14 Level document object on token.document.level
  const lvlObj = { id: "floor2", elevation: { bottom: 6, top: 12 } };
  const lvlInfo = resolveSceneLevelElevation(lvlObj, null);
  assert.equal(lvlInfo.base, 6);
  const tokV14Obj = { document: { elevation: 0, level: lvlObj } };
  assert.equal(extractTokenElevationMeters(tokV14Obj, { units: "м" }), 6);

  // 2. token-rings-v14 handles destroyed token and Combatant.isDefeated without throwing
  let visCalls = 0;
  const destroyedTok = {
    id: "d1", destroyed: true,
    ring: { enabled: true, configureVisuals() { visCalls++; }, flashColor() { visCalls++; } }
  };
  withGlobals({ game: { settings: { get: () => true } } }, () => {
    assert.equal(applyTokenRingVisual(destroyedTok, { key: "turn", color: 0xe6c15c }), false);
    assert.equal(flashTokenRing(destroyedTok, { color: 0xe6c15c }), false);
    assert.equal(visCalls, 0);
  });

  const tokDef = { id: "t-def", actor: { system: { wounds: { value: 10, max: 10 } } } };
  const st = resolveTokenRingState(tokDef, { combat: { combatants: [{ tokenId: "t-def", defeated: false, isDefeated: true }] } });
  assert.equal(st.key, "defeated");

  // Unstyled idle token is NOT redundantly reset by refreshAllTokenRings
  let idleCalls = 0;
  const idleTok = {
    id: "t-idle", actor: { system: { wounds: { value: 10, max: 10 }, conditions: {} } },
    ring: { enabled: true, configureVisuals() { idleCalls++; } }
  };
  withGlobals({
    game: { settings: { get: () => true }, combat: null },
    canvas: { ready: true, tokens: { placeables: [idleTok] } }
  }, () => {
    assert.equal(refreshAllTokenRings(), 0);
    assert.equal(idleCalls, 0, "Untouched idle token must not get redundant configureVisuals({}) calls");
    teardownDynamicTokenRings();
  });

  // 3. smart-templates falls back to MeasuredTemplate when v14 placeRegion throws, and handles bad grid values
  const badGridRes = collectTargetsInRegionOrTemplate(
    { shapes: [{ type: "circle", x: 100, y: 100, radius: 200 }] },
    { grid: { gridSize: 0, gridDistance: -5, units: "м" }, tokens: [] }
  );
  assert.deepEqual(badGridRes.targets, []);

  let legacyCreated = 0;
  await withGlobals({
    canvas: {
      ready: true,
      dimensions: { size: 100, distance: 2, width: 1000, height: 1000 },
      tokens: { controlled: [], placeables: [] },
      regions: { placeRegion: async () => { throw new Error("No REGION_CREATE permission"); } },
      scene: {
        id: "sc1",
        grid: { size: 100, distance: 2, units: "м" },
        createEmbeddedDocuments: async (_type, arr) => { legacyCreated += arr.length; return [{ id: "mt1", t: "circle", x: 500, y: 500, distance: 4 }]; }
      }
    }
  }, async () => {
    const spec = extractTemplateSpecFromWeapon({ blastMeters: 4 });
    const placed = await placeSmartTemplate(spec, { applyTargets: false, postSummary: false });
    assert.ok(placed, "Must gracefully fall back to MeasuredTemplate when v14 placeRegion throws");
    assert.equal(placed.docType, "MeasuredTemplate");
    assert.equal(legacyCreated, 1);
  });
});

test("Checkup 9: Malformed dice, null actors, double-apply warp protection, NPC create null, and PDF canvas release", async () => {
  // 1. tracker-v2-rows: null actor has hasBudget: false (never renders fake ОД 0/0)
  const nullRow = collectCombatantRowState(null, { id: "cb-null" });
  assert.equal(nullRow.hasBudget, false);
  assert.equal(buildCombatantRowExtrasHtml(nullRow, { canAct: false }), "");

  // bindCombatantRowHandlers idempotency without AbortController
  const listeners = new Set();
  const mockHost = {
    addEventListener(_ev, fn) { listeners.add(fn); },
    removeEventListener(_ev, fn) { listeners.delete(fn); },
    querySelector: () => null
  };
  withGlobals({ AbortController: undefined }, () => {
    bindCombatantRowHandlers(mockHost, { combatants: new Map() });
    bindCombatantRowHandlers(mockHost, { combatants: new Map() });
    assert.equal(listeners.size, 1, "Must not duplicate click listeners even without AbortController");
  });

  // 2. rule-enrichers rejects 0d10 / 2d0 and catches throwing Roll
  assert.equal(parseDamageTag("0d10 I"), null);
  assert.equal(parseDamageTag("2d0 E"), null);
  await withGlobals({
    game: { user: { isGM: true, targets: new Set() } },
    canvas: { tokens: { controlled: [{ actor: { id: "a1", isOwner: true } }] } },
    Roll: class { async evaluate() { throw new Error("Bad Roll"); } }
  }, async () => {
    const res = await executeDamageTag("2d10 I");
    assert.equal(res, null, "Throwing Roll in executeDamageTag must be caught cleanly");
  });

  // 3. group-saves & gm-swarm survive throwing Roll on bad formula
  await withGlobals({
    game: { user: { isGM: true } },
    Roll: class { async evaluate() { throw new Error("SyntaxError in dice"); } }
  }, async () => {
    const dmgHits = [];
    await applyGroupSaveFailure(
      { failAction: "damage", failDamage: "2d10+2", failed: [{ actor: { id: "a1", name: "Боец", isOwner: true } }] },
      { applyDamageFn: async (_a, d) => dmgHits.push(d.rawDamage) }
    );
    assert.equal(dmgHits.length, 1);
    assert.ok(dmgHits[0] >= 4 && dmgHits[0] <= 22, "Fallback simple dice must evaluate cleanly when Roll throws");

    const vol = await executeSwarmVolley({
      attackers: [{ id: "x1", name: "Гвардеец", bs: 50 }],
      damageFormula: "1d10+3",
      silent: true
    });
    assert.equal(vol.ok, true);
  });

  // 4. warp-voyage blocks double-apply even when passed a stale un-mutated report copy
  let shipUpdates = 0;
  let storedHistory = [{ id: "wv-1", appliedToShip: false, totals: { hullDelta: -4, moraleDelta: -5, crewDelta: -3 } }];
  const mockShip = {
    id: "ship1", name: "Меч", type: "ship",
    system: { hullIntegrity: { value: 40, max: 40 }, crew: { morale: 100, population: 100 } },
    update: async () => { shipUpdates++; }
  };
  await withGlobals({
    game: {
      user: { isGM: true },
      actors: { get: () => mockShip },
      settings: {
        get: () => storedHistory,
        set: async (_ns, _k, val) => { storedHistory = val; }
      }
    },
    ui: { notifications: { info: () => {}, warn: () => {} } }
  }, async () => {
    const repCopy1 = { id: "wv-1", shipId: "ship1", appliedToShip: false, totals: { hullDelta: -4, moraleDelta: -5, crewDelta: -3 } };
    const repCopy2 = { id: "wv-1", shipId: "ship1", appliedToShip: false, totals: { hullDelta: -4, moraleDelta: -5, crewDelta: -3 } };
    const r1 = await applyWarpVoyageToShip(repCopy1, mockShip);
    const r2 = await applyWarpVoyageToShip(repCopy2, mockShip);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, false);
    assert.equal(r2.reason, "Already applied");
    assert.equal(shipUpdates, 1, "Warp voyage damage must NEVER apply twice to the same ship");
  });

  // 5. npc-forge handles null Actor.create cleanly
  await withGlobals({
    game: { user: { isGM: true } },
    Actor: { create: async () => null }
  }, async () => {
    const res = await spawnForgedNpc({ tier: "trooper", faction: "imperium_guard", role: "gunner" });
    assert.equal(res.ok, false);
    assert.equal(res.reason, "create-failed");
  });

  // 6. ship-vehicle-pdf-export handles null models safely & catches export errors
  assert.ok(buildShipPrintHtmlBody(null).includes("Пустотный Корабль"));
  assert.ok(buildVehiclePrintHtmlBody(null).includes("Боевая Техника"));
  const noDomPdf = await exportShipOrVehiclePdf({ type: "ship", name: "Фрегат", system: {} });
  assert.equal(noDomPdf.ok, false);
  assert.equal(noDomPdf.reason, "no-dom");
});

// ═════════════════════════════════════════════════════════════════════════════
//  6. ARCHITECTURAL INVARIANTS ACROSS ALL 21 OWNED MODULES
// ═════════════════════════════════════════════════════════════════════════════

test("Checkup 10: All 21 owned modules obey <= 1000 LOC, zero Cyrillic \\b/\\w regexes, and L1/L3 boundaries", () => {
  const owned = [
    "module/apps/smart-templates.mjs",
    "module/apps/group-saves.mjs",
    "module/apps/void-tactical-grid.mjs",
    "module/apps/combat-vfx.mjs",
    "module/apps/squad-cohesion.mjs",
    "module/constants/squad-mode.mjs",
    "module/combat/tracker-v2-rows.mjs",
    "module/apps/gm-swarm.mjs",
    "module/apps/combat-telemetry.mjs",
    "module/apps/xp-advisor.mjs",
    "module/apps/rule-enrichers.mjs",
    "module/apps/body-paperdoll.mjs",
    "module/apps/onboarding-tour.mjs",
    "module/apps/token-rings-v14.mjs",
    "module/combat/elevation-3d.mjs",
    "module/apps/warp-voyage.mjs",
    "module/apps/loot-acquisition.mjs",
    "module/apps/party-auspex.mjs",
    "module/apps/npc-forge.mjs",
    "module/apps/hotbar-macros-v2.mjs",
    "module/apps/ship-vehicle-pdf-export.mjs"
  ];

  const stripCmt = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const cyrWordBoundaryRe = /\/[^/\n]*(?:\\[bwBW][^/\n]*[А-Яа-яЁё]|[А-Яа-яЁё][^/\n]*\\[bwBW])[^/\n]*\//;
  for (const rel of owned) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 1000, `${rel} exceeds 1000 LOC (${lines})`);
    assert.equal(cyrWordBoundaryRe.test(stripCmt(src)), false, `${rel} contains Cyrillic \\b/\\w regex`);
    if (rel.startsWith("module/constants/")) {
      assert.ok(!/from\s+["']\.\.\//.test(src), `L1 violation in ${rel}`);
    }
    if (rel.startsWith("module/combat/")) {
      assert.ok(!/from\s+["']\.\.\/(?:apps|sheets|boot|seed)\//.test(src), `L3 violation in ${rel}`);
    }
  }
});
