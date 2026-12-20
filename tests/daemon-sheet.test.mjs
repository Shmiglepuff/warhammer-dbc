import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { infamyContext } from "../module/apps/infamy-points.mjs";
import { rollActiveShield } from "../module/combat/damage/shield-roll.mjs";
import { _toggleDaemonSorcerousBarrier, _rollInnateShield } from "../module/combat/shield.mjs";
import { buildShieldData } from "../module/sheets/helpers/combat-gear.mjs";
import { applyAspirationsContext } from "../module/sheets/helpers/abilities.mjs";
import { WARP_TABS, evaluateTerminalState, resolveHitScan } from "../module/ui/cogitator-terminal.mjs";
import {
  DOMINION_MODIFIERS,
  hasUnnaturalWillpower,
  actorDaemonFeatures,
  resolvePossessionRound,
  computeHostEjectionInfo,
  computeWarpInstabilityResult,
  resolveDominionAttempt,
  computeVesselFeastHeal
} from "../module/constants/daemon-automation.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeFlagStore(initial = {}) {
  const store = { ...initial };
  return {
    flags: { "warhammer-dbc": store },
    getFlag(ns, key) { return ns === "warhammer-dbc" ? store[key] : undefined; },
    async setFlag(ns, key, val) { if (ns === "warhammer-dbc") store[key] = val; }
  };
}

function withRollStub(fixedTotal, fn) {
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const prevConfig = globalThis.CONFIG;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.Roll = class StubRoll {
    constructor(formula) { this.formula = formula; this.total = fixedTotal; }
    async evaluate() { return this; }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "Daemon" }),
    create: async (data) => { messages.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.game = {
    ...(prevGame || {}),
    settings: { get: () => "publicroll" },
    user: { id: "gm1", isGM: true }
  };
  return Promise.resolve()
    .then(() => fn(messages))
    .finally(() => {
      globalThis.Roll = prevRoll;
      globalThis.ChatMessage = prevChat;
      globalThis.CONFIG = prevConfig;
      globalThis.game = prevGame;
    });
}

test("Daemon & Demon Prince Infamy Points unlock all Corruption tiers (effective Cor 100) while preserving god restrictions and mortal behavior", () => {
  const daemon = {
    type: "daemon",
    system: { allegiance: "tzeentch", corruption: { value: 0 }, characteristics: { inf: { total: 45, bonus: 4 } } },
    items: []
  };
  const dCtx = infamyContext(daemon, "tzeentch", { ip: 3, ipMax: 4, showCounter: true, loyal: false });
  assert.equal(dCtx.cor, 100, "Daemon must have effective Corruption 100 for Infamy abilities");
  const byKey = Object.fromEntries(dCtx.ipAbilities.map(a => [a.key, a]));
  assert.equal(byKey.success.available, true, "Cor 20+ 'Успех' must be unlocked on Daemon");
  assert.equal(byKey.speed.available, true, "Cor 60+ 'Скорость' must be unlocked on Daemon");
  assert.equal(byKey.recover.available, true, "Cor 60+ 'Приход в себя' must be unlocked on Daemon");
  assert.equal(byKey.boost.available, false, "Tzeentch restriction ('Усиление') must still apply");

  const prince = {
    type: "demonPrince",
    system: { allegiance: "nurgle", corruption: { value: 0 }, characteristics: { inf: { total: 60, bonus: 6 } } },
    items: []
  };
  const pCtx = infamyContext(prince, "nurgle", { ip: 5, ipMax: 6, showCounter: true, loyal: false });
  assert.equal(pCtx.cor, 100, "Demon Prince must also have effective Corruption 100");
  assert.equal(pCtx.ipAbilities.find(a => a.key === "reroll").available, false, "Nurgle restriction ('Переброс') must apply");
  assert.equal(pCtx.ipAbilities.find(a => a.key === "speed").available, true, "Cor 60+ 'Скорость' must be unlocked on Demon Prince");

  const mortal = {
    type: "character",
    system: { alignment: "heretic", corruption: { value: 10 }, characteristics: { inf: { total: 40, bonus: 4 } } },
    items: []
  };
  const mCtx = infamyContext(mortal, "undivided", { ip: 2, ipMax: 4, showCounter: true, loyal: false });
  assert.equal(mCtx.cor, 10);
  assert.equal(mCtx.ipAbilities.find(a => a.key === "speed").available, false, "Mortal with Cor 10 must stay locked out of Cor 60 abilities");
});

test("True Form innate penetrating warp shield (1-10) works in rollActiveShield including ignoreDome and Distortion (-5xX)", async () => {
  const khorneDaemon = {
    id: "d-khorne",
    name: "Кровопускатель",
    type: "daemon",
    system: { allegiance: "khorne", form: "trueForm" },
    items: { contents: [] },
    ...makeFlagStore()
  };

  // Roll 8 <= 10 -> blocked even against ignoreDome (penetrating shield!)
  await withRollStub(8, async (msgs) => {
    const res = await rollActiveShield(khorneDaemon, { ignoreDome: true });
    assert.deepEqual(res, { blocked: true, overloaded: false });
    assert.equal(msgs.length, 1);
    assert.match(msgs[0].content, /Истинная Форма/);
  });

  // Distortion(1): penetrating is exempt with -5 penalty -> effective rating 5 (roll 6 misses, roll 5 blocks)
  await withRollStub(6, async () => {
    const res = await rollActiveShield(khorneDaemon, { distortionRating: 1 });
    assert.deepEqual(res, { blocked: false, overloaded: false });
  });
  await withRollStub(5, async () => {
    const res = await rollActiveShield(khorneDaemon, { distortionRating: 1 });
    assert.deepEqual(res, { blocked: true, overloaded: false });
  });

  // Distortion(2): 10 - 10 = 0 -> no active shield
  await withRollStub(1, async () => {
    const res = await rollActiveShield(khorneDaemon, { distortionRating: 2 });
    assert.equal(res, null);
  });

  // skipWarp skips True Form warp shield; vessel form has no True Form shield
  await withRollStub(1, async () => {
    assert.equal(await rollActiveShield(khorneDaemon, { skipWarp: true }), null);
    const vesselDaemon = { ...khorneDaemon, system: { allegiance: "khorne", form: "vessel" } };
    assert.equal(await rollActiveShield(vesselDaemon), null);
  });
});

test("Tzeentch Sorcerous Barrier toggle syncs both sorcerousBarrierOff flag and Bestiary forcefield item + buildShieldData & _rollInnateShield", async () => {
  const barrierItem = {
    id: "ff-tz",
    type: "forcefield",
    name: "Чародейский Барьер (1-35)",
    system: {
      equipped: true, status: "active", shieldType: "dome", shieldNature: "warp",
      ratingMin: 1, ratingMax: 35, currentRating: 35, overloadThreshold: 0, quality: "common"
    },
    async update(patch) {
      if ("system.status" in patch) this.system.status = patch["system.status"];
      if ("system.equipped" in patch) this.system.equipped = patch["system.equipped"];
      if ("system.currentRating" in patch) this.system.currentRating = patch["system.currentRating"];
    }
  };
  const tzeentchDaemon = {
    id: "d-tz",
    name: "Розовый Ужас",
    type: "daemon",
    system: { allegiance: "tzeentch", form: "vessel" },
    items: { contents: [barrierItem] },
    ...makeFlagStore({ sorcerousBarrierOff: false })
  };

  // Active by default -> blocks roll 30 and shows in buildShieldData
  let shieldData = buildShieldData(tzeentchDaemon);
  assert.equal(shieldData.activeShield?.currentRating, 35);
  await withRollStub(30, async () => {
    const r = await rollActiveShield(tzeentchDaemon);
    assert.deepEqual(r, { blocked: true, overloaded: false });
  });

  // Toggle OFF -> disables BOTH flag AND item; rollActiveShield returns null in vessel form; buildShieldData has no active shield
  const tRes = await _toggleDaemonSorcerousBarrier(tzeentchDaemon);
  assert.equal(tRes.off, true);
  assert.equal(tzeentchDaemon.getFlag("warhammer-dbc", "sorcerousBarrierOff"), true);
  assert.equal(barrierItem.system.status, "inactive");
  assert.equal(barrierItem.system.equipped, false);
  shieldData = buildShieldData(tzeentchDaemon);
  assert.equal(shieldData.activeShield, null);
  await withRollStub(5, async () => {
    assert.equal(await rollActiveShield(tzeentchDaemon), null);
  });

  // Toggle ON -> restores both flag and item
  await _toggleDaemonSorcerousBarrier(tzeentchDaemon);
  assert.equal(tzeentchDaemon.getFlag("warhammer-dbc", "sorcerousBarrierOff"), false);
  assert.equal(barrierItem.system.status, "active");

  // Manual daemon without forcefield item surfaces innate shields in buildShieldData and rolls via _rollInnateShield
  const manualKhorne = {
    id: "d-manual",
    name: "Вестник Кхорна",
    type: "daemon",
    system: { allegiance: "khorne", form: "trueForm" },
    items: { contents: [] },
    ...makeFlagStore()
  };
  const manualData = buildShieldData(manualKhorne);
  assert.equal(manualData.activeShield?.isInnate, true);
  assert.equal(manualData.activeShield?.innateKind, "trueForm");
  assert.equal(manualData.activeShield?.currentRating, 10);
  await withRollStub(7, async (msgs) => {
    const res = await _rollInnateShield(manualKhorne, "trueForm");
    assert.equal(res.absorbed, true);
    assert.equal(res.rating, 10);
    assert.equal(msgs.length, 1);
  });
});

test("Daemon lifecycle hooks initialize Herald IP, block Khorne psyker, and clean stale locus/gifts/bftbg on allegiance switch", async () => {
  const prevHooks = globalThis.Hooks;
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  const prevFoundry = globalThis.foundry;
  const handlers = {};
  globalThis.Hooks = { on: (name, fn) => { (handlers[name] ??= []).push(fn); } };
  globalThis.game = {
    user: { id: "gm1", isGM: true },
    users: { activeGM: null },
    scenes: []
  };
  globalThis.ui = { windows: {} };
  globalThis.foundry = { applications: { instances: new Map() } };

  try {
    // Re-import with fresh query param so _registered resets inside isolated module instance
    const mod = await import(`../module/hooks/document-lifecycle.mjs?daemonTest=${Date.now()}`);
    mod.registerDocumentLifecycleHooks();

    // 1. preCreateActor: Herald gets initial infamyPoints, Khorne forces isPsyker=false
    let prePatch = null;
    const preActor = {
      type: "daemon",
      updateSource: (p) => { prePatch = p; }
    };
    for (const h of handlers.preCreateActor || []) {
      h(preActor, {
        type: "daemon",
        system: { allegiance: "khorne", rank: "herald", isPsyker: true, characteristics: { inf: { base: 45 } } }
      });
    }
    assert.equal(prePatch?.system?.isPsyker, false, "Khorne daemon must not start as psyker");
    assert.equal(prePatch?.system?.infamyPoints, 4, "Herald daemon must start with Inf.b infamyPoints");

    // 2. updateActor: Switching Tzeentch -> Khorne prunes Tzeentch locus & gifts, disables psyker
    const updates = [];
    const daemonActor = {
      id: "d-switch",
      type: "daemon",
      img: "systems/warhammer-dbc/assets/icons/Tzeentch.png",
      prototypeToken: { texture: { src: "systems/warhammer-dbc/assets/icons/Tzeentch.png" } },
      system: {
        allegiance: "khorne",
        rank: "herald",
        isPsyker: true,
        activeLocus: "refraction", // Tzeentch-only locus
        gifts: ["hg_1", "hg_28", "hg_24"], // all + tzeentch + khorne
        infamyPoints: 0,
        characteristics: { inf: { total: 40, bonus: 4 } }
      },
      ...makeFlagStore({ bftbgStacks: 4 }),
      getActiveTokens: () => [],
      async update(patch) { updates.push(patch); }
    };

    for (const h of handlers.updateActor || []) {
      await h(daemonActor, { system: { allegiance: "khorne" } }, {}, "gm1");
    }
    assert.equal(updates.length, 1);
    assert.equal(updates[0]["system.isPsyker"], false);
    assert.equal(updates[0]["system.activeLocus"], "", "Invalid Tzeentch locus must be cleared on Khorne switch");
    assert.deepEqual(updates[0]["system.gifts"], ["hg_1", "hg_24"], "Tzeentch-only gift hg_28 must be pruned while keeping universal & Khorne gifts");

    // 3. updateActor: Leaving Khorne resets bftbgStacks; promoting to Herald initializes infamyPoints
    updates.length = 0;
    daemonActor.system.allegiance = "nurgle";
    daemonActor.system.rank = "herald";
    daemonActor.system.infamyPoints = 0;
    for (const h of handlers.updateActor || []) {
      await h(daemonActor, { system: { allegiance: "nurgle", rank: "herald" } }, {}, "gm1");
    }
    assert.equal(updates.length, 1);
    assert.equal(updates[0]["flags.warhammer-dbc.bftbgStacks"], 0, "Leaving Khorne must reset Blood for the Blood God stacks");
    assert.equal(updates[0]["system.infamyPoints"], 4, "Promoting to Herald with 0 IP must initialize infamyPoints to Inf.b");
  } finally {
    globalThis.Hooks = prevHooks;
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
    globalThis.foundry = prevFoundry;
  }
});

test("Daemon telemetry: WARP_TABS, evaluateTerminalState, resolveHitScan, and applyAspirationsContext", () => {
  assert.equal(WARP_TABS.has("daemonlore"), true, "WARP_TABS must include daemonlore");
  assert.equal(WARP_TABS.has("apotheosis"), true, "WARP_TABS must include apotheosis");

  const daemon = {
    id: "abc123",
    type: "daemon",
    system: {
      allegiance: "khorne",
      wounds: { value: 18, max: 20, critical: 0 },
      experience: { current: 500, spent: 1000, total: 1500 },
      bio: {}
    },
    items: []
  };
  const term = evaluateTerminalState(daemon);
  assert.equal(term.subjectId, "DAEMON-ABC123");
  assert.deepEqual(term.xp, { current: 500, spent: 1000, total: 1500 });

  const scan = resolveHitScan(daemon);
  assert.equal(scan.code, "DAEMON // KHORNE");
  assert.equal(scan.label, "Демон · Кхорн");

  const princeScan = resolveHitScan({
    id: "dp1",
    type: "demonPrince",
    system: { allegiance: "tzeentch" },
    items: []
  });
  assert.equal(princeScan.code, "PRINCE // TZEENTCH");
  assert.equal(princeScan.label, "Демон-Принц · Тзинч");

  const notesCtx = { actor: daemon };
  applyAspirationsContext(notesCtx, daemon.system);
  assert.equal(notesCtx.hideAspirations, true);
  assert.equal(notesCtx.showHomeworld, false);
  assert.equal(notesCtx.showDivination, false);
});

test("Static CSS & HBS contracts for Daemon sheet: container-type, no sigil clipping, god palette bridge, zero raw triples, <300 LOC", () => {
  const hbsPath = path.join(ROOT, "templates/actor/daemon-sheet.hbs");
  const hbs = fs.readFileSync(hbsPath, "utf8");
  const lines = hbs.split(/\r?\n/).length;
  assert.ok(lines < 300, `daemon-sheet.hbs must stay under 300 lines (got ${lines})`);
  assert.equal(hbs.includes("{{{"), false, "daemon-sheet.hbs must not use raw {{{ triple stashes");
  assert.equal(hbs.includes("fa-portal-enter"), false, "daemon-sheet.hbs must not use FontAwesome Pro icon fa-portal-enter");
  for (const needle of [
    'name="system.wounds.value"',
    'name="system.wounds.critical"',
    "daemon-manifest-btn",
    "daemon-mockery-btn",
    "daemon-locus-chat-btn",
    "daemon-gift-chat",
    "daemon-conds-panel",
    "bcx-cond-toggle",
    "cg-conds-strip"
  ]) {
    assert.ok(hbs.includes(needle), `daemon-sheet.hbs missing expected control '${needle}'`);
  }

  const statsHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-stats.hbs"), "utf8");
  assert.ok(statsHbs.includes('{{#unless (eq actor.type "daemon")}}'), "tab-stats.hbs must hide mortal Insanity/Corruption meters on daemon");
  assert.ok(hbs.includes("stats-buffs-strip.hbs"), "daemon-sheet.hbs must include stats-buffs-strip.hbs for ActiveEffects/buffs");

  const combatHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-combat.hbs"), "utf8");
  assert.ok(combatHbs.includes('(ne system.allegiance "khorne")'), "tab-combat.hbs must block Khorne psy subtab");
  assert.ok(combatHbs.includes("data-innate="), "tab-combat.hbs must support innate daemon shield controls");

  const notesHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-notes.hbs"), "utf8");
  assert.ok(notesHbs.includes('{{#unless (eq actor.type "daemon")}}'), "tab-notes.hbs must hide mortal body-type & checkboxes on daemon");

  const relSheetCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sheet-reliquary.css"), "utf8");
  assert.match(
    relSheetCss,
    /:is\(\.character,\s*\.daemon,\s*\.demon-prince\)\s+\.sheet-body\s*\{\s*container-type:\s*inline-size;/,
    "cog-sheet-reliquary.css must enable container-type: inline-size on .daemon and .demon-prince .sheet-body"
  );

  const relActorsCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-actors-reliquary.css"), "utf8");
  assert.match(
    relActorsCss,
    /:is\(\.daemon,\s*\.demon-prince\)\.wh-themed\s*\{[\s\S]*--cs-acc:\s*var\(--g\)/,
    "cog-actors-reliquary.css must bridge Chaos God palette (--g/--gd) to Reliquary --cs-* tokens"
  );
  assert.ok(relActorsCss.includes(".dx-plaque select"), "cog-actors-reliquary.css must unbox .dx-plaque select");

  const daemonSheetCss = fs.readFileSync(path.join(ROOT, "styles/sheets/daemon-sheet.css"), "utf8");
  assert.equal(/\.daemon-sigil\s*\{[^}]*overflow:\s*hidden/.test(daemonSheetCss), false, "Legacy .daemon-sigil overflow:hidden must be removed");
  assert.equal(daemonSheetCss.includes("backdrop-filter"), false);

  const cogDaemonCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-daemon.css"), "utf8");
  assert.equal(cogDaemonCss.includes("backdrop-filter"), false);
  assert.match(cogDaemonCss, /\.dx-portrait\s*\{[^}]*overflow:\s*visible/, ".dx-portrait must keep overflow: visible");

  // Регрессия v0.8.28: сетка Боя (.cbx-summary) не оставляет .cbx-def в неявной 2-й колонке, подвкладки не обрезают «Рукопашная», нет ▓▓▓
  const tabsRelCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sheet-tabs-reliquary.css"), "utf8");
  assert.match(tabsRelCss, /@container\s*\(max-width:\s*620px\)[\s\S]*\.cbx-summary\s*>\s*\.cbx-card[\s\S]*grid-column:\s*1\s*\/\s*-1\s*!important/);
  const cogCombatCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-combat.css"), "utf8");
  assert.match(cogCombatCss, /\.cbx-subtabs\s+\.cbx-subtab\s*\{\s*flex:\s*1\s+1\s+auto\s*!important/);
  assert.equal(hbs.includes("▓▓"), false, "daemon-sheet.hbs should use runic seals instead of monospace block shading");
  for (const needle of ["daemon-possess-btn", "daemon-dominion-btn", "daemon-presence-btn", "daemon-phase-btn", "daemon-feast-btn", "dx-man-step"]) {
    assert.ok(hbs.includes(needle), `daemon-sheet.hbs missing automation button '${needle}'`);
  }

  const chatAbil = fs.readFileSync(path.join(ROOT, "module/hooks/chat-abilities.mjs"), "utf8");
  for (const cls of [".wh-daemon-instab-apply", ".wh-daemon-possess-next", ".wh-daemon-possess-repel-dmg", ".wh-daemon-possess-host", ".wh-daemon-possess-leave", ".wh-daemon-fear-roll"]) {
    assert.ok(chatAbil.includes(cls), `chat-abilities.mjs missing handler for ${cls}`);
  }
});

test("Daemon automation: Possession Attack (W vs W to 5 DoS, Unnatural W rule, Host ejection), Dominion, Warp Instability (1d5+DoF & banish), and Vessel Feast", () => {
  // 1. Атака Одержимостью (стр. 109): 5 суммарных Успехов + правило Unnatural W
  const r1 = resolvePossessionRound({
    daemonRoll: 25, daemonThr: 50, daemonUnnatW: true,
    targetRoll: 48, targetThr: 40, targetUnnatW: false,
    daemonWins: 0, targetWins: 0
  });
  assert.equal(r1.roundWinner, "daemon");
  assert.equal(r1.daemonWins, 4);
  assert.equal(r1.status, "ongoing");

  // Жертва побеждает против демона с Unnatural W — форсированная ничья НЕ применяется (стр. 109)
  const r2 = resolvePossessionRound({
    daemonRoll: 75, daemonThr: 50, daemonUnnatW: true,
    targetRoll: 12, targetThr: 45, targetUnnatW: false,
    daemonWins: r1.daemonWins, targetWins: r1.targetWins
  });
  assert.equal(r2.roundWinner, "target");
  assert.equal(r2.unnatTieIgnored, true);
  assert.equal(r2.targetWins, 4);
  assert.equal(r2.status, "ongoing");

  // Демон добивает до 5+ -> Одержимость завершена
  const r3 = resolvePossessionRound({
    daemonRoll: 20, daemonThr: 50,
    targetRoll: 40, targetThr: 45,
    daemonWins: r2.daemonWins, targetWins: r2.targetWins
  });
  assert.equal(r3.roundWinner, "daemon");
  assert.ok(r3.daemonWins >= 5);
  assert.equal(r3.status, "possessed");

  // Жертва набирает 5+ -> Отпор (1d10 E + 24 ч)
  const repelled = resolvePossessionRound({
    daemonRoll: 90, daemonThr: 40,
    targetRoll: 5, targetThr: 50,
    daemonWins: 1, targetWins: 0
  });
  assert.equal(repelled.status, "repelled");

  // Стабильность / выброс из живого Хоста (стр. 393)
  assert.equal(computeHostEjectionInfo({ daemonWp: 55, daemonWpB: 5, daemonInfB: 4, hostWp: 40 }).stable, true);
  const ej = computeHostEjectionInfo({ daemonWp: 35, daemonWpB: 3, daemonInfB: 2, hostWp: 55 });
  assert.equal(ej.stable, false);
  assert.equal(ej.ejectFormula, "1d10+4");
  assert.equal(ej.incorporealMin, 7);

  // 2. Варп-Нестабильность (стр. 110): 1d5 + Провалы и авто-изгнание при < 0 Ран
  const instOk = computeWarpInstabilityResult({ success: true, deg: 2, rating: 1, d5Roll: 4, curWounds: 10, veil: 0, form: "trueForm" });
  assert.equal(instOk.damage, 0);
  assert.equal(instOk.banished, false);

  const instDmg = computeWarpInstabilityResult({ success: false, deg: 3, rating: 1, d5Roll: 4, curWounds: 10, veil: 0, form: "trueForm" });
  assert.equal(instDmg.damage, 7, "1d5 (4) + 3 fails = 7 unsoakable E Dmg");
  assert.equal(instDmg.nextWounds, 3);
  assert.equal(instDmg.banished, false);

  const instBanish = computeWarpInstabilityResult({ success: false, deg: 3, rating: 1, d5Roll: 5, curWounds: 5, veil: 0, form: "trueForm" });
  assert.equal(instBanish.damage, 8);
  assert.equal(instBanish.nextWounds, 0);
  assert.equal(instBanish.banished, true, "Wounds < 0 immediately banishes daemon to the Warp");

  const veilBanish = computeWarpInstabilityResult({ success: true, deg: 5, rating: 1, d5Roll: 0, curWounds: 30, veil: -1, form: "trueForm" });
  assert.equal(veilBanish.banished, true);
  assert.equal(veilBanish.banishReason, "veil");

  // 3. Демоническое Владычество (стр. 393–394)
  assert.ok(DOMINION_MODIFIERS.some(m => m.key === "trueName" && m.mod === 30));
  const autoFail = resolveDominionAttempt({ daemonRank: "herald", daemonInf: 65, daemonWp: 50, daemonWpB: 5, daemonInfB: 6, masterInf: 45, masterWp: 60, masterWpB: 6 });
  assert.equal(autoFail.autoFailed, true);
  assert.equal(autoFail.winner, "daemon");
  assert.equal(autoFail.immunityDays, 11);

  const masterWin = resolveDominionAttempt({
    daemonRank: "lesser", daemonInf: 25, daemonWp: 40, daemonWpB: 4, daemonInfB: 2,
    masterInf: 35, masterWp: 50, masterWpB: 5, masterMod: 30,
    daemonRoll: 55, masterRoll: 20
  });
  assert.equal(masterWin.autoFailed, false);
  assert.equal(masterWin.winner, "master");
  assert.equal(masterWin.controlDays, 5);

  const boundDef = resolveDominionAttempt({
    daemonRank: "lesser", daemonInf: 25, daemonWp: 40, daemonWpB: 4, daemonInfB: 2,
    masterInf: 35, masterWp: 45, masterWpB: 4,
    daemonRoll: 65, masterRoll: 40,
    alreadyBound: true, alreadyBoundDos: 3
  });
  assert.equal(boundDef.boundBonus, 30);
  assert.equal(boundDef.daemonThr, 70);

  // 4. Поглощение трупа (Вселение) + определение черт демона
  assert.deepEqual(computeVesselFeastHeal({ curWounds: 8, maxWounds: 15, corpseMaxWounds: 12 }), { healed: 7, nextWounds: 15, full: true });
  const daemonActor = {
    system: { form: "trueForm", gifts: ["hg_8"], characteristics: { wp: { total: 52, bonus: 5, supernatural: 2 } } },
    items: [
      { type: "trait", name: "Fear (3)", system: { rating: 3 } },
      { type: "trait", name: "Daemonic Presence (-10/20)", system: {} }
    ],
    ...makeFlagStore({ phasedIncorporeal: true })
  };
  assert.equal(hasUnnaturalWillpower(daemonActor), true);
  const feat = actorDaemonFeatures(daemonActor);
  assert.equal(feat.fearRating, 3);
  assert.equal(feat.presencePenalty, 10);
  assert.equal(feat.presenceRange, 20);
  assert.equal(feat.hasPossession, true);
  assert.equal(feat.hasPhase, true);
  assert.equal(feat.isIncorporeal, true);
  assert.equal(feat.possessionRangeM, 5);
});
