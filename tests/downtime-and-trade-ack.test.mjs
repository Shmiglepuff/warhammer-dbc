// tests/downtime-and-trade-ack.test.mjs
// Юнит-тесты для Межсессионки / Варп-перелёта и синхронного ACK + готовности стола Биржи.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DOWNTIME_ACTIVITIES,
  WARP_TRANSIT_EVENTS,
  computeTransitSummary,
  resolveDowntimeAssignment,
  rollWarpTransitEvents,
  summarizeWarpEvents,
  buildDowntimeChatHtml
} from "../module/apps/downtime/engine.mjs";
import {
  DOWNTIME_SETTING,
  normalizeDowntimeState,
  loadDowntimeState,
  saveDowntimeState,
  applyDowntimeOpAsGM,
  registerDowntimeSync
} from "../module/apps/downtime/store.mjs";
import {
  createTradeDealTemplate,
  sanitizeTradeDeal,
  applyTradeDealPatch,
  applyTradeOpAsGM,
  applyTradeOpWithDetail,
  commitTradeDealViaGM,
  transferActorWallet,
  setTradeDealReadiness,
  installTradeSocketListener
} from "../module/apps/trade/store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeSeqRng(values) {
  let i = 0;
  return () => {
    const v = values[i % values.length];
    i++;
    return v;
  };
}

test("Downtime engine: 7 activities, transit summary, warp risk scaling & deterministic resolutions", () => {
  for (const k of ["craft", "biolab", "medicae", "training", "repair", "campaign", "retinue"]) {
    assert.ok(DOWNTIME_ACTIVITIES[k], `Missing activity ${k}`);
    assert.ok(DOWNTIME_ACTIVITIES[k].label.length > 0);
    assert.ok(DOWNTIME_ACTIVITIES[k].daysPerShift >= 1);
  }
  assert.ok(WARP_TRANSIT_EVENTS.length >= 12);
  for (const sev of ["calm", "omen", "hazard", "breach"]) {
    assert.ok(WARP_TRANSIT_EVENTS.some(e => e.severity === sev), `Missing warp severity ${sev}`);
  }

  const sumDown = computeTransitSummary({
    days: 10,
    warpTransit: false,
    assignments: [
      { id: "a1", actorId: "pc1", actorName: "Адепт", kind: "craft", shifts: 6 },
      { id: "a2", actorId: "pc1", actorName: "Адепт", kind: "training", shifts: 6 }
    ]
  });
  assert.equal(sumDown.warpEventRolls, 0);
  assert.equal(sumDown.totalShifts, 12);
  assert.equal(sumDown.shiftsByActor.pc1.overloaded, true);

  const sumWarpSafe = computeTransitSummary({ days: 21, warpTransit: true, gellerActive: true, hasNavigator: true });
  const sumWarpNoNav = computeTransitSummary({ days: 21, warpTransit: true, gellerActive: true, hasNavigator: false });
  const sumWarpNoGeller = computeTransitSummary({ days: 21, warpTransit: true, gellerActive: false, hasNavigator: true });
  assert.equal(sumWarpSafe.warpEventRolls, 3);
  assert.ok(sumWarpNoNav.warpEventRolls > sumWarpSafe.warpEventRolls);
  assert.ok(sumWarpNoGeller.warpEventRolls > sumWarpSafe.warpEventRolls);
  assert.equal(sumWarpNoGeller.warpRiskTier, "critical");

  // Training respects Fast Learner XP (+25% and -25%)
  const trPos = resolveDowntimeAssignment(
    { id: "t1", actorId: "pc1", actorName: "Адепт", kind: "training", targetLabel: "Стрельба", shifts: 4 },
    { days: 8, actorSnapshot: { fastLearnerPct: 25 }, rng: makeSeqRng([0.2]) }
  );
  assert.equal(trPos.metrics.baseXp, 100);
  assert.equal(trPos.metrics.bonusXp, 25);
  assert.equal(trPos.metrics.totalXp, 125);

  const trNeg = resolveDowntimeAssignment(
    { id: "t2", actorId: "pc2", actorName: "Огрин", kind: "training", shifts: 4 },
    { days: 8, actorSnapshot: { fastLearnerPct: -25 }, rng: makeSeqRng([0.2]) }
  );
  assert.equal(trNeg.metrics.totalXp, 75);

  // Medicae caps wounds healed to missing wounds and clears fatigue
  const med = resolveDowntimeAssignment(
    { id: "m1", actorId: "pc1", actorName: "Адепт", kind: "medicae", shifts: 3 },
    { days: 6, actorSnapshot: { woundsValue: 10, woundsMax: 12, fatigue: 4, critical: 1, toughnessBonus: 4, medicaeSkill: 50 }, rng: makeSeqRng([0.1]) }
  );
  assert.equal(med.metrics.woundsHealed, 2);
  assert.equal(med.metrics.fatigueCleared, 4);
  assert.equal(med.actorDeltas.criticalDelta, -1);

  // Craft, biolab, repair, campaign, retinue all resolve cleanly
  const cr = resolveDowntimeAssignment({ kind: "craft", projectId: "p1", targetLabel: "Болтер", shifts: 3 }, { days: 5, rng: makeSeqRng([0.15]) });
  assert.equal(cr.metrics.projectId, "p1");
  assert.ok(cr.metrics.estimatedSuccesses > 0);

  const bio = resolveDowntimeAssignment({ kind: "biolab", shifts: 2 }, { days: 6, rng: makeSeqRng([0.2]) });
  assert.equal(bio.metrics.growthCyclesCompleted, 2);

  const rep = resolveDowntimeAssignment({ kind: "repair", shifts: 3 }, { days: 3, rng: makeSeqRng([0.1]) });
  assert.ok(rep.actorDeltas.hullDelta >= 3);

  const cmp = resolveDowntimeAssignment({ kind: "campaign", targetLabel: "Дело еретиков", shifts: 2 }, { days: 4, rng: makeSeqRng([0.1]) });
  assert.ok(cmp.metrics.stealthRecovered > 0 && cmp.metrics.intelClues >= 1);

  const ret = resolveDowntimeAssignment({ kind: "retinue", shifts: 2 }, { days: 6, actorSnapshot: { loyalty: 90, strength: 8 }, rng: makeSeqRng([0.05]) });
  assert.equal(ret.metrics.outcome, "triumph");
  assert.equal(ret.metrics.loyaltyDelta, 3);

  // Warp events without Geller field skew to breach
  const breachEvents = rollWarpTransitEvents({ days: 14, gellerActive: false, hasNavigator: false, rng: makeSeqRng([0.7, 0.2]) });
  assert.ok(breachEvents.length >= 4);
  assert.ok(breachEvents.every(e => e.severity === "breach"));
  const wTot = summarizeWarpEvents(breachEvents);
  assert.equal(wTot.worstSeverity, "breach");
  assert.ok(wTot.hullDelta < 0);

  // XSS escaping in chat HTML
  const html = buildDowntimeChatHtml({
    title: '<script>alert("xss")</script>',
    mode: "warp",
    days: 7,
    shipName: '<img src=x onerror=1>',
    totalShifts: 3,
    suppliesUsed: 1,
    results: [{ actorName: '<b>Bad</b>', activityLabel: "Крафт", targetLabel: '"quoted"', summary: '<svg onload=1>', note: '<script>' }],
    warpEvents: [{ day: 3, severity: "breach", title: '<img onerror=2>', summary: '<script>x</script>', effects: { hullDelta: -5 } }]
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img "));
  assert.ok(!html.includes("<svg "));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("Downtime store: normalization caps history at 30, GM vs player relay permissions, idempotent registerDowntimeSync", async () => {
  const manyHist = Array.from({ length: 45 }, (_, i) => ({ id: `h${i}`, title: `Цикл ${i}`, mode: "downtime", days: 5 }));
  const norm = normalizeDowntimeState({ mode: "warp", days: 999, history: manyHist });
  assert.equal(norm.mode, "warp");
  assert.equal(norm.days, 365);
  assert.equal(norm.history.length, 30);

  const prevGame = globalThis.game;
  const mem = new Map();
  const registered = new Map();
  const gmUser = { id: "u-gm", isGM: true };
  const playerUser = { id: "u-p1", isGM: false };
  const pc1 = { id: "pc1", ownership: { "u-p1": 3 }, testUserPermission: (u, l) => u.isGM || (u.id === "u-p1" && l === "OWNER") };
  const pc2 = { id: "pc2", ownership: { "u-p2": 3 }, testUserPermission: (u) => u.isGM };

  globalThis.game = {
    user: gmUser,
    users: { activeGM: gmUser, get: (id) => ({ "u-gm": gmUser, "u-p1": playerUser })[id] || null },
    actors: { get: (id) => ({ pc1, pc2 })[id] || null },
    settings: {
      settings: registered,
      register: (ns, key, cfg) => { registered.set(`${ns}.${key}`, cfg); mem.set(key, cfg.default); },
      get: (_ns, key) => mem.get(key),
      set: async (_ns, key, val) => { mem.set(key, val); return val; }
    }
  };
  try {
    registerDowntimeSync();
    registerDowntimeSync();
    assert.equal(registered.has(`warhammer-dbc.${DOWNTIME_SETTING}`), true);

    await saveDowntimeState({
      title: "Переход к Станции",
      mode: "warp",
      days: 14,
      assignments: [{ id: "a-other", actorId: "pc2", actorName: "Чужой", kind: "craft" }]
    });
    assert.equal(loadDowntimeState().mode, "warp");

    // Non-GM player can add own assignment but cannot change GM's mode/days or delete other player's assignment
    const okP = await applyDowntimeOpAsGM({
      op: "saveState",
      state: {
        title: "Взлом",
        mode: "downtime",
        days: 1,
        assignments: [{ id: "a-own", actorId: "pc1", actorName: "Свой", kind: "medicae" }]
      }
    }, playerUser);
    assert.equal(okP, true);
    const after = loadDowntimeState();
    assert.equal(after.mode, "warp", "Non-GM must not overwrite mode");
    assert.equal(after.days, 14, "Non-GM must not overwrite days");
    assert.equal(after.assignments.length, 2, "Other player's assignment preserved and own assignment added");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Trade Joint Table readiness: GM-only gmApproved, auto-reset on terms change, and synchronous socket ACK", async () => {
  // 1. Template & auto-reset on lot/market/relation/bonus changes
  const d0 = createTradeDealTemplate({ title: "Обмен", marketKey: "frontier_port", createdBy: "u-p1" });
  assert.equal(d0.playerReady, false);
  assert.equal(d0.gmApproved, false);

  const readyDeal = sanitizeTradeDeal({ ...d0, playerReady: true, gmApproved: true });
  assert.equal(readyDeal.playerReady, true);
  assert.equal(readyDeal.gmApproved, true);

  // Changing title does NOT reset readiness
  const renamed = applyTradeDealPatch(readyDeal, { title: "Новое имя" });
  assert.equal(renamed.playerReady, true);
  assert.equal(renamed.gmApproved, true);

  // Changing offerLots, wantLots, marketKey, relation, offerBonusOc, or wantBonusOc resets BOTH!
  for (const patch of [
    { offerLots: [{ id: "l1", name: "Сталь", qty: 1, customUnitValue: 50 }] },
    { wantLots: [{ id: "l2", name: "Болтер", qty: 1, customUnitValue: 100 }] },
    { marketKey: "imperial_factorum" },
    { relation: 1 },
    { offerBonusOc: 50 },
    { wantBonusOc: -25 }
  ]) {
    const next = applyTradeDealPatch(readyDeal, { ...patch, playerReady: true, gmApproved: true });
    assert.equal(next.playerReady, false, `playerReady must reset on ${Object.keys(patch)[0]}`);
    assert.equal(next.gmApproved, false, `gmApproved must reset on ${Object.keys(patch)[0]}`);
  }

  // 2. Socket request/response ACK end-to-end simulation (Player -> GM -> ACK back to Player)
  const prevGame = globalThis.game;
  const mem = new Map([
    ["tradeDeals", []],
    ["tradeContracts", []],
    ["tradeHistory", []],
    ["tradeBroadcast", null]
  ]);
  const gmUser = { id: "u-gm", isGM: true, name: "GM" };
  const playerUser = { id: "u-p1", isGM: false, name: "Player" };

  // Two-sided mock socket bus routing emits between player and GM handlers
  const gmListeners = [];
  const playerListeners = [];
  const gmSocket = {
    on: (_ch, fn) => gmListeners.push(fn),
    emit: (_ch, msg) => {
      // GM emits response back to player
      const saved = globalThis.game.user;
      globalThis.game.user = playerUser;
      for (const fn of playerListeners) fn(msg, gmUser.id);
      globalThis.game.user = saved;
    }
  };
  const playerSocket = {
    on: (_ch, fn) => playerListeners.push(fn),
    emit: (_ch, msg) => {
      // Player emits request to GM
      const saved = globalThis.game.user;
      globalThis.game.user = gmUser;
      for (const fn of gmListeners) fn(msg, playerUser.id);
      globalThis.game.user = saved;
    }
  };

  globalThis.game = {
    user: gmUser,
    users: {
      activeGM: gmUser,
      get: (id) => ({ "u-gm": gmUser, "u-p1": playerUser })[id] || null
    },
    actors: { get: () => null },
    settings: {
      get: (_ns, k) => mem.get(k),
      set: async (_ns, k, v) => { mem.set(k, v); return v; }
    },
    socket: gmSocket
  };

  try {
    installTradeSocketListener(gmSocket);
    installTradeSocketListener(playerSocket);

    // Seed deal via GM
    const created = await applyTradeOpAsGM({ op: "upsertDeal", deal: d0 }, gmUser);
    assert.equal(created, true);

    // Player attempts to forge gmApproved via patchDeal -> stripped!
    const forgedPatch = await applyTradeOpWithDetail({ op: "patchDeal", dealId: d0.id, patch: { gmApproved: true, playerReady: true } }, playerUser);
    assert.equal(forgedPatch.ok, true);
    assert.equal(mem.get("tradeDeals")[0].gmApproved, false, "Non-GM cannot set gmApproved via patchDeal");
    assert.equal(mem.get("tradeDeals")[0].playerReady, true);

    // Player attempts setDealReadiness("gm") -> rejected with clear error!
    const forgedReady = await applyTradeOpWithDetail({ op: "setDealReadiness", dealId: d0.id, side: "gm", ready: true }, playerUser);
    assert.equal(forgedReady.ok, false);
    assert.match(forgedReady.error, /Ведущ/i);

    // GM approves via setTradeDealReadiness
    assert.equal(await setTradeDealReadiness(d0.id, "gm", true), true);
    assert.equal(mem.get("tradeDeals")[0].gmApproved, true);

    // Switch active context to player + playerSocket to verify real socket ACK round-trip!
    globalThis.game.user = playerUser;
    globalThis.game.socket = playerSocket;

    // Player commits empty deal -> receives real GM rejection error via ACK!
    const commitFail = await commitTradeDealViaGM({ dealId: d0.id });
    assert.equal(commitFail.ok, false);
    assert.match(commitFail.error, /пуста|проведена/i);

    // Player toggles playerReady=false via real socket ACK
    const readyOk = await setTradeDealReadiness(d0.id, "player", false);
    assert.equal(readyOk, true);
    assert.equal(mem.get("tradeDeals")[0].playerReady, false);

    // Player tries invalid wallet transfer -> receives real GM error via ACK!
    const xferFail = await transferActorWallet({ fromActorId: "missing", toActorId: "other", currencyKey: "thrones", amount: 10 });
    assert.equal(xferFail.ok, false);
    assert.ok(xferFail.error.length > 0);

    // Fallback when game.socket is unavailable (e.g. unit test without socket)
    let flagPayload = null;
    globalThis.game.socket = null;
    playerUser.setFlag = async (_ns, _key, val) => { flagPayload = val; return true; };
    const fbRes = await commitTradeDealViaGM({ dealId: d0.id });
    assert.equal(fbRes.ok, true);
    assert.equal(fbRes.fallback, true);
    assert.equal(flagPayload?.action, "whTradeOp");
  } finally {
    globalThis.game = prevGame;
  }
});

test("All created and edited .mjs files stay strictly under 750 lines", () => {
  const checked = [
    "module/apps/downtime/engine.mjs",
    "module/apps/downtime/store.mjs",
    "module/apps/downtime/execute.mjs",
    "module/apps/downtime-hub.mjs",
    "module/apps/trade/store.mjs",
    "module/apps/trade/store-sanitize.mjs",
    "module/apps/trade/store-gm-exec.mjs",
    "module/apps/trade/exchange-context.mjs",
    "module/apps/trade/exchange-events.mjs",
    "module/apps/trade/exchange-resolution.mjs",
    "module/apps/trade/wallet-ui.mjs"
  ];
  for (const rel of checked) {
    const lines = fs.readFileSync(path.join(ROOT, rel), "utf8").split(/\r?\n/).length;
    assert.ok(lines < 750, `${rel} has ${lines} lines (must be strictly < 750)`);
  }
});
