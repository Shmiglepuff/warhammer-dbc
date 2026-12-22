import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { resolveAuthorizedScene, validateSoulBurn, validateWeaponPropEffect } from "../module/helpers/socket-auth.mjs";
import { evaluateTechIron } from "../module/helpers/tech-iron.mjs";
import { parseTechProcess, formatTechSustain } from "../module/constants/tech-header.mjs";
import { canEditActor } from "../module/automation/core/actor-access.mjs";
import { pickBestCandidate } from "../module/seed/world-sync/match-diff.mjs";
import { HOT_TEMPLATES, DEFERRED_TEMPLATES } from "../module/helpers/template-loader.mjs";
import { withProtectorateLock } from "../module/apps/protectorate/actions.mjs";
import { buildRitualData } from "../module/apps/veil/rituals.mjs";
import { buildJourneyData } from "../module/apps/veil/warp-journey.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("v0.6.5 Domain A: socket-auth scene authorization, soul-burn, and weapon-prop validators block exploits", () => {
  const prepScene = { id: "prep", active: false, tokens: [] };
  const liveScene = { id: "live", active: true, tokens: [] };
  const gmUser = { id: "gm", isGM: true };
  const player = { id: "u1", isGM: false };

  // Secret GM prep scene rejected for non-GM, allowed for GM
  assert.equal(resolveAuthorizedScene({ parent: prepScene }, player), null);
  assert.equal(resolveAuthorizedScene({ parent: prepScene }, gmUser), prepScene);
  assert.equal(resolveAuthorizedScene({ parent: liveScene }, player), liveScene);

  // Soul-burn validator rejects forged high damage or missing card proof
  const sbDeny = validateSoulBurn(
    { targetUuid: "Actor.t1", amount: 200, messageId: "missing" },
    { requester: player, actor: { id: "t1", uuid: "Actor.t1", isOwner: false }, token: { parent: liveScene }, message: null }
  );
  assert.equal(sbDeny.ok, false);

  // Weapon-prop validator rejects non-whitelisted conditions / arbitrary damage formulas
  const wpDeny = validateWeaponPropEffect(
    { targetUuid: "Actor.t1", propKey: "evil", conditionId: "dead", burnFormula: "99d100" },
    { requester: player, actor: { id: "t1", uuid: "Actor.t1" }, token: { parent: liveScene }, message: null }
  );
  assert.equal(wpDeny.ok, false);
});

test("v0.6.5 Domain A: tech-iron reverse substring bug fixed & tech-header parses split/leading-int processes", () => {
  // Plain "Топор" must NOT satisfy "Топор Омниссии"
  const plainAxeActor = {
    type: "character",
    items: [{ type: "weapon", name: "Топор", system: { equipped: true, quality: "common" } }],
    system: { characteristics: { int: { total: 40, bonus: 4 } } }
  };
  const ironRes = evaluateTechIron(plainAxeActor, "Топор Омниссии");
  assert.equal(ironRes.ok, false, "Plain 'Топор' must not match 'Топор Омниссии'");

  // Leading integer + half cog and split ⚡+⚙ parsing
  const pSplit = parseTechProcess("1⚡ + 1⚙");
  assert.equal(pSplit.canProcess, true);
  assert.equal(pSplit.sustainEnergy, 1);
  assert.equal(pSplit.sustainCog, 1);

  const pHalf = parseTechProcess("1½, 1");
  assert.equal(pHalf.canProcess, true);
  assert.equal(pHalf.sustainHalf, true);
  assert.equal(pHalf.sustainCog, 1);
  assert.ok(!formatTechSustain({ sustainable: true, sustainCost: 1 }).includes("⚙⚙"));
});

test("v0.6.5 Domain B: secondary GM blocked on requireActiveGM & world-sync separates personal vs vehicle weapons", () => {
  const prevGame = globalThis.game;
  globalThis.game = {
    user: { id: "gm2", isGM: true },
    users: { activeGM: { id: "gm1", isGM: true } }
  };
  try {
    const actor = { isOwner: true };
    assert.equal(canEditActor(actor, { requireActiveGM: true }), false, "Secondary GM must be rejected when requireActiveGM=true");
    assert.equal(canEditActor(actor, { requireActiveGM: false }), true);
  } finally {
    globalThis.game = prevGame;
  }

  // Personal weapon with DataModel default vehicleMount object ({ isMounted: false }) must NOT match a vehicle weapon
  const personalWeapon = {
    type: "weapon",
    name: "Болтер",
    system: { vehicleMount: { isMounted: false, slot: "" } }
  };
  const vehicleCandidate = {
    type: "weapon",
    name: "Болтер",
    system: { vehicleMount: { isMounted: true, slot: "hull" } }
  };
  assert.equal(
    pickBestCandidate(personalWeapon, [vehicleCandidate], { actorType: "character" }),
    null,
    "Personal weapon must not match mounted vehicle weapon candidate"
  );
});

test("v0.6.5 Domain C: ActorSheet defines isChar & svgUid, and Observer safe-view controls are wired", () => {
  const sheetSrc = fs.readFileSync(path.join(root, "module/sheets/actor-sheet.mjs"), "utf8");
  assert.match(sheetSrc, /const\s+isChar\s*=\s*this\.actor\.type\s*===\s*"character";/);
  assert.match(sheetSrc, /context\.svgUid\s*=/);
  const lazySrc = fs.readFileSync(path.join(root, "module/sheets/actor/lazy-tabs.mjs"), "utf8");
  assert.match(lazySrc, /\.psy-chat-btn/);
  assert.match(lazySrc, /\.tech-chat-btn/);
  assert.match(lazySrc, /\.paths-toggle-btn/);
});

test("v0.6.5 Domain D: Veil <select> persistence, BattleHQ corrupt-entry guard, Protectorate FIFO lock, dead class deleted", async () => {
  // Veil Rituals & Warp Journey expose selected IDs
  const prevGame = globalThis.game;
  const prevCanvas = globalThis.canvas;
  globalThis.canvas = { tokens: { placeables: [{ actor: { id: "a1" } }, { actor: { id: "a2" } }] } };
  globalThis.game = {
    user: { isGM: true },
    actors: [
      { id: "a1", name: "A1", type: "character", isOwner: true, system: { characteristics: { wp: { total: 40 }, int: { total: 40 }, fel: { total: 40 } }, skills: {} } },
      { id: "a2", name: "A2", type: "character", isOwner: true, system: { characteristics: { wp: { total: 50 }, int: { total: 50 }, fel: { total: 50 } }, skills: {} } },
      { id: "s1", name: "Ship 1", type: "ship", isOwner: true, system: { officers: {} } },
      { id: "s2", name: "Ship 2", type: "ship", isOwner: true, system: { officers: {} } }
    ],
    settings: {
      get: () => { throw new Error("corrupt setting"); }
    }
  };
  globalThis.game.actors.filter = (fn) => Array.prototype.filter.call(globalThis.game.actors, fn);
  globalThis.game.actors.get = (id) => Array.prototype.find.call(globalThis.game.actors, x => x.id === id) || null;
  try {
    const appStub = {
      ritual: { ritualistId: "a2", summon: {}, curseSymp: {}, numerology: {}, gmMod: 0, extraMod: 0 },
      journey: { shipId: "s2", duration: "short", route: "stable", navId: "", mods: {} },
      warp: { navId: "" },
      _uiState: { navId: "" }
    };
    const rData = buildRitualData(appStub);
    assert.equal(rData.ritualistId, "a2");
    assert.equal(rData.actors.find(a => a.id === "a2")?.selected, true);
    const jData = buildJourneyData(appStub);
    assert.equal(jData.shipId, "s2");
    assert.equal(jData.ships.find(s => s.id === "s2")?.selected, true);

    // BattleHQ loadRosterState flags read failure rather than silently returning clean []
    const prevFoundry = globalThis.foundry;
    globalThis.foundry = {
      ...(prevFoundry || {}),
      applications: {
        api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (c) => c, DialogV2: class {} },
        sheets: { ActorSheetV2: class {}, ItemSheetV2: class {} }
      }
    };
    try {
      const { loadRosterState } = await import("../module/apps/battle-hq.mjs");
      const rosterState = loadRosterState();
      assert.equal(rosterState.loadFailed, true);
      assert.deepEqual(rosterState.list, []);
    } finally {
      globalThis.foundry = prevFoundry;
    }
  } finally {
    globalThis.game = prevGame;
    globalThis.canvas = prevCanvas;
  }

  // Protectorate lock serializes concurrent async tasks in strict FIFO order
  const order = [];
  await Promise.all([
    withProtectorateLock(async () => { order.push("1-start"); await new Promise(r => setTimeout(r, 15)); order.push("1-end"); }),
    withProtectorateLock(async () => { order.push("2-start"); order.push("2-end"); })
  ]);
  assert.deepEqual(order, ["1-start", "1-end", "2-start", "2-end"]);

  // Dead 433-LOC StarSystemsOverview class removed
  const overviewSrc = fs.readFileSync(path.join(root, "module/apps/systems-overview.mjs"), "utf8");
  assert.ok(!overviewSrc.includes("class StarSystemsOverview"), "Dead StarSystemsOverview class must stay deleted");
});

test("v0.6.5 Modular Templates & SYSTEM_MAP.md invariants: HOT<=15, zero .hbs>=300 LOC, SYSTEM_MAP.md present", () => {
  assert.ok(HOT_TEMPLATES.length <= 15, `HOT_TEMPLATES grew past 15: ${HOT_TEMPLATES.length}`);
  assert.ok(DEFERRED_TEMPLATES.length >= 70, `Expected >= 70 deferred sub-partials, got ${DEFERRED_TEMPLATES.length}`);

  const walkHbs = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walkHbs(p, out);
      else if (ent.name.endsWith(".hbs")) out.push(p);
    }
    return out;
  };
  const oversized = [];
  for (const f of walkHbs(path.join(root, "templates"))) {
    const loc = fs.readFileSync(f, "utf8").split(/\r?\n/).length;
    if (loc >= 300) oversized.push(`${path.relative(root, f).replace(/\\/g, "/")} (${loc} LOC)`);
  }
  assert.deepEqual(oversized, [], `Oversized .hbs templates >= 300 LOC:\n${oversized.join("\n")}`);

  const mapPath = path.join(root, "SYSTEM_MAP.md");
  assert.ok(fs.existsSync(mapPath), "SYSTEM_MAP.md must exist");
  const mapTxt = fs.readFileSync(mapPath, "utf8");
  assert.match(mapTxt, /flowchart TB/);
  assert.match(mapTxt, /Хочу изменить X/);
  assert.match(mapTxt, /socket-auth/);
});
