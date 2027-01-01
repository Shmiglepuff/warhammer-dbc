import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { registerGmRequestHandler, installGmRelay, sendGmRequest } from "../module/helpers/socket-auth/relay.mjs";
import { inOwnerTurn } from "../module/helpers/document-turn.mjs";
import { batchUpdateActors, batchUpdateTokens } from "../module/helpers/batch-update.mjs";
import { findRecentMessage } from "../module/apps/gm-console/sockets.mjs";
import {
  TELEMETRY_SETTING,
  TELEMETRY_ACTIVE_SETTING,
  readTelemetryStore,
  writeTelemetryStore,
  flushLiveTelemetry
} from "../module/apps/combat-telemetry.mjs";
import { LAZY_CSS_BUNDLES } from "../tools/build-release.mjs";
import { PRE_CORE_BUNDLES } from "../module/helpers/lazy-css.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeSocketBus() {
  const listeners = new Map();
  const makePeer = (userId) => ({
    on(ch, fn) {
      if (!listeners.has(ch)) listeners.set(ch, []);
      listeners.get(ch).push({ userId, fn });
    },
    emit(ch, msg) {
      const list = listeners.get(ch) || [];
      for (const l of list) {
        if (l.userId === userId) continue; // Foundry socket never echoes to sender
        queueMicrotask(() => l.fn(structuredClone(msg), userId));
      }
    }
  });
  return { makePeer };
}

test("Netcode P0-1: sendGmRequest uses ephemeral game.socket with ACK, server senderId, and 0 User DB writes", async () => {
  const prevGame = globalThis.game;
  const gm = { id: "gm1", isGM: true, active: true };
  let flagWrites = 0;
  const player = {
    id: "p1",
    isGM: false,
    active: true,
    setFlag: async () => { flagWrites++; }
  };
  const users = new Map([[gm.id, gm], [player.id, player]]);
  users.activeGM = gm;

  const bus = makeSocketBus();
  const gmSock = bus.makePeer(gm.id);
  const plSock = bus.makePeer(player.id);

  const order = [];
  registerGmRequestHandler("netcodeTestOp", async (payload, requester) => {
    order.push(`start:${payload.seq}:${requester.id}`);
    await new Promise(r => setTimeout(r, 15));
    order.push(`end:${payload.seq}:${requester.id}`);
  });

  // Bind GM side first
  globalThis.game = { user: gm, users, socket: gmSock };
  installGmRelay();

  // Switch global game to player and send 2 concurrent requests — must serialize on GM and ACK back
  // (Switch game pointer to GM inside handler delivery via custom peer wrapper)
  const relayBus = [];
  const sharedSock = {
    on(ch, fn) { relayBus.push(fn); },
    emit(ch, msg) {
      // Simulate server delivering player -> GM then GM ACK -> player
      queueMicrotask(async () => {
        if (msg.whGmRelay === 1) {
          const saved = globalThis.game;
          globalThis.game = { user: gm, users, socket: sharedSock };
          try { for (const fn of [...relayBus]) await fn(msg, player.id); }
          finally { globalThis.game = saved; }
        } else if (msg.whGmRelay === 2) {
          const saved = globalThis.game;
          globalThis.game = { user: player, users, socket: sharedSock };
          try { for (const fn of [...relayBus]) await fn(msg, gm.id); }
          finally { globalThis.game = saved; }
        }
      });
    }
  };

  try {
    globalThis.game = { user: player, users, socket: sharedSock };
    const [ok1, ok2] = await Promise.all([
      sendGmRequest("netcodeTestOp", { seq: 1 }, { timeout: 2000 }),
      sendGmRequest("netcodeTestOp", { seq: 2 }, { timeout: 2000 })
    ]);
    assert.equal(ok1, true);
    assert.equal(ok2, true);
    assert.equal(flagWrites, 0, "Ephemeral socket relay must perform 0 user.setFlag DB writes");
    assert.deepEqual(order, [
      "start:1:p1", "end:1:p1",
      "start:2:p1", "end:2:p1"
    ], "Per-action queue on activeGM must serialize concurrent requests");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Netcode P0-3: inOwnerTurn coordinates via activeGM memory lock with 0 actor.update DB writes", async () => {
  const prevGame = globalThis.game;
  const gm = { id: "gm1", isGM: true, active: true };
  const p1 = { id: "p1", isGM: false, active: true };
  const users = Object.assign([gm, p1], {
    activeGM: gm,
    get: (id) => (id === gm.id ? gm : id === p1.id ? p1 : null)
  });

  let actorDbWrites = 0;
  const actor = {
    id: "a1",
    uuid: "Actor.a1",
    testUserPermission: () => true,
    update: async () => { actorDbWrites++; }
  };

  const lockListeners = [];
  const sock = {
    on(_ch, fn) { lockListeners.push(fn); },
    emit(_ch, msg) {
      queueMicrotask(async () => {
        if (msg.whTurnLock === 1) {
          const saved = globalThis.game;
          globalThis.game = { user: gm, users, socket: sock };
          try { for (const fn of [...lockListeners]) await fn(msg, p1.id); }
          finally { globalThis.game = saved; }
        } else if (msg.whTurnLock === 2) {
          const saved = globalThis.game;
          globalThis.game = { user: p1, users, socket: sock };
          try { for (const fn of [...lockListeners]) await fn(msg, gm.id); }
          finally { globalThis.game = saved; }
        }
      });
    }
  };

  try {
    globalThis.game = { user: p1, users, socket: sock };
    const result = await inOwnerTurn(actor, "scan", async () => "ok-zero-db");
    assert.equal(result, "ok-zero-db");
    assert.equal(actorDbWrites, 0, "inOwnerTurn must NOT write Lamport bakery tickets to Actor DB");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Netcode P0-2: combat telemetry splits active setting from 8-battle history archive", async () => {
  const prevGame = globalThis.game;
  const gm = { id: "gm1", isGM: true };
  const store = new Map([
    [`warhammer-dbc.${TELEMETRY_SETTING}`, { active: null, history: [{ id: "old1", sceneName: "Old", rounds: 3, actors: {}, highlights: [] }] }],
    [`warhammer-dbc.${TELEMETRY_ACTIVE_SETTING}`, null]
  ]);
  const writes = [];
  globalThis.game = {
    user: gm,
    users: { activeGM: gm },
    settings: {
      settings: store,
      get: (ns, k) => store.get(`${ns}.${k}`),
      set: async (ns, k, v) => { writes.push(k); store.set(`${ns}.${k}`, v); }
    }
  };
  try {
    await writeTelemetryStore({ active: { id: "live1", combatId: "c1", sceneName: "Bridge", rounds: 2, actors: {}, highlights: [] }, history: [] });
    assert.ok(writes.includes(TELEMETRY_ACTIVE_SETTING));
    assert.ok(writes.includes(TELEMETRY_SETTING));
    assert.equal(store.get(`warhammer-dbc.${TELEMETRY_SETTING}`).active, null, "History setting should keep active=null when split setting exists");
    const read = readTelemetryStore();
    assert.equal(read.active?.id, "live1");
    await flushLiveTelemetry();
  } finally {
    globalThis.game = prevGame;
  }
});

test("Netcode P1-6: batchUpdateActors & batchUpdateTokens deduplicate and batch via updateDocuments", async () => {
  const prevGame = globalThis.game;
  const prevActor = globalThis.Actor;

  const a1 = { id: "a1", isToken: false, update: async () => { throw Error("should batch world actors"); } };
  const a2 = { id: "a2", isToken: false, update: async () => { throw Error("should batch world actors"); } };
  let unlinkedCalls = 0;
  const a3 = { id: "a3", isToken: true, update: async () => { unlinkedCalls++; return a3; } };

  const worldBatches = [];
  globalThis.Actor = { updateDocuments: async (docs) => { worldBatches.push(docs); return docs; } };
  globalThis.game = { actors: new Map([["a1", a1], ["a2", a2]]) };

  try {
    const updated = await batchUpdateActors([
      { actor: a1, patch: { "system.conditions.pinned": false } },
      { actor: a1, patch: { "system.fatigue.value": 2 } }, // merged with first patch for a1
      { actor: a2, patch: { "system.conditions.pinned": false } },
      { actor: a3, patch: { "system.conditions.pinned": false } }
    ]);
    assert.equal(updated.length, 3);
    assert.equal(worldBatches.length, 1);
    assert.deepEqual(worldBatches[0], [
      { _id: "a1", "system.conditions.pinned": false, "system.fatigue.value": 2 },
      { _id: "a2", "system.conditions.pinned": false }
    ]);
    assert.equal(unlinkedCalls, 1);

    const tokenBatches = [];
    const scene = { updateEmbeddedDocuments: async (t, list) => { tokenBatches.push({ t, list }); } };
    const cnt = await batchUpdateTokens([
      { tokenDoc: { id: "t1", parent: scene }, patch: { hidden: true } },
      { tokenDoc: { id: "t2", parent: scene }, patch: { hidden: false } }
    ]);
    assert.equal(cnt, 2);
    assert.equal(tokenBatches.length, 1);
    assert.equal(tokenBatches[0].t, "Token");
    assert.equal(tokenBatches[0].list.length, 2);
  } finally {
    globalThis.game = prevGame;
    globalThis.Actor = prevActor;
  }
});

test("Netcode P2-11: findRecentMessage resolves immediately via createChatMessage hook without polling wait", async () => {
  const prevGame = globalThis.game;
  const prevHooks = globalThis.Hooks;
  const hookMap = new Map();
  let nextId = 1;
  globalThis.Hooks = {
    on(ev, fn) { const id = nextId++; hookMap.set(id, { ev, fn }); return id; },
    off(_ev, id) { hookMap.delete(id); }
  };
  globalThis.game = { messages: { contents: [] } };
  try {
    const t0 = Date.now();
    const p = findRecentMessage(m => m.id === "m-fast", { tries: 6, delayMs: 250 });
    queueMicrotask(() => {
      const msg = { id: "m-fast" };
      for (const h of [...hookMap.values()]) if (h.ev === "createChatMessage") h.fn(msg);
    });
    const found = await p;
    assert.equal(found?.id, "m-fast");
    assert.ok(Date.now() - t0 < 200, "Event-driven findRecentMessage must resolve immediately");
    assert.equal(hookMap.size, 0, "Hook must be cleaned up after resolution");
  } finally {
    globalThis.game = prevGame;
    globalThis.Hooks = prevHooks;
  }
});

test("Netcode P1-5: Radmin VPN boot slimming — lazy actor-sheet & nightlords CSS + lazy veil-overlay JS", () => {
  assert.ok(Array.isArray(LAZY_CSS_BUNDLES["actor-sheet-pre"]) && LAZY_CSS_BUNDLES["actor-sheet-pre"].length >= 20);
  assert.deepEqual(LAZY_CSS_BUNDLES["actor-sheet-rt"], ["cog/cog-sheet-reliquary.css", "cog/cog-sheet-tabs-reliquary.css"]);
  assert.deepEqual(LAZY_CSS_BUNDLES.nightlords, ["nightlords.css"]);
  assert.ok(PRE_CORE_BUNDLES.has("actor-sheet-pre"));
  assert.ok(PRE_CORE_BUNDLES.has("nightlords"));

  // Ensure veil-overlay.mjs is NOT statically imported by eager boot modules
  const initSrc = fs.readFileSync(path.join(ROOT, "module/boot/init.mjs"), "utf8");
  const veilBootSrc = fs.readFileSync(path.join(ROOT, "module/apps/veil/boot.mjs"), "utf8");
  assert.equal(/from\s+["']\.\.\/apps\/veil-overlay\.mjs["']/.test(initSrc), false);
  assert.equal(/from\s+["']\.\.\/veil-overlay\.mjs["']/.test(veilBootSrc), false);
});
