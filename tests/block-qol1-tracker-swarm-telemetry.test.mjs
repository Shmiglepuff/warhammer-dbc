import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  collectCombatantRowState,
  buildCombatantRowExtrasHtml,
  bindCombatantRowHandlers
} from "../module/combat/tracker-v2-rows.mjs";
import {
  toRoman,
  computeSwarmVolleyHits,
  computeSwarmVolleyPlan,
  planBatchTokenVariation,
  executeSwarmVolley,
  applyBatchDamageOrCondition,
  applyBatchTokenVariation
} from "../module/apps/gm-swarm.mjs";
import {
  TELEMETRY_SETTING,
  MAX_TELEMETRY_HISTORY,
  createEmptyTelemetry,
  recordTelemetryEvent,
  parseChatMessageForTelemetry,
  buildCombatTelemetrySummary,
  postTelemetryToChat,
  exportTelemetryToRecap,
  registerCombatTelemetry
} from "../module/apps/combat-telemetry.mjs";
import { SESSION_RECAP_SETTING, defaultRecapState } from "../module/apps/session-recap.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ═════════════════════════════════════════════════════════════════════════════
//  1. TRACKER 2.0 (tracker-v2-rows.mjs + tracker.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("Tracker 2.0: collectCombatantRowState collects budget, all tactical pills + OW, and primary equipped weapon", () => {
  const actor = {
    id: "act1",
    name: "Брат Торк",
    type: "character",
    system: {
      hands: { main: "w2" },
      conditions: {
        bleeding: true,
        bleedingLevel: 3,
        burning: true,
        stunned: true,
        stunnedRounds: 2,
        pinned: true,
        prone: true,
        blinded: true,
        unconscious: true,
        helpless: true,
        deafened: true,
        shaken: true
      }
    },
    flags: {
      "warhammer-dbc": {
        overwatch: { active: true, weaponName: "Болтер", coneAngle: 45 }
      }
    },
    items: [
      { id: "w1", type: "weapon", name: "Боевой нож", system: { equipped: true, weaponClass: "melee" } },
      { id: "w2", type: "weapon", name: "Болтер Годвин", system: { equipped: true, weaponClass: "basic" } },
      { id: "w3", type: "weapon", name: "Плазмоган", system: { equipped: false, weaponClass: "basic" } }
    ]
  };
  const combatant = {
    id: "cb1",
    flags: { "warhammer-dbc": { turnBudget: { ap: 1, react: 0 } } }
  };

  const st = collectCombatantRowState(actor, combatant, { isActive: true, showDetails: true });
  assert.equal(st.combatantId, "cb1");
  assert.equal(st.firstWeaponId, "w2");
  assert.equal(st.firstWeaponName, "Болтер Годвин");
  assert.equal(st.hasOverwatch, true);
  assert.equal(st.ap, 0); // stunned => calcMaxAP=0 clamps ap to 0
  assert.equal(st.react, 0);

  const labels = st.pills.map(p => p.label);
  for (const expected of [
    "Кров. 3", "Горит", "Оглуш. 2р", "Подавл.", "Лежит",
    "Ослепл.", "Без созн.", "Беспом.", "Оглуш. слух", "Шок", "OW"
  ]) {
    assert.ok(labels.includes(expected), `Missing tactical pill: ${expected} (got ${labels.join(", ")})`);
  }
});

test("Tracker 2.0: buildCombatantRowExtrasHtml hides numeric AP/React for non-owned enemies and escapes XSS", () => {
  const actor = {
    id: "enemy1",
    name: "Еретик",
    type: "character",
    system: { conditions: { pinned: true, burning: true } },
    flags: {
      "warhammer-dbc": {
        overwatch: { active: true, weaponName: '<img src=x onerror="alert(1)">' }
      }
    },
    items: [{ id: "w1", type: "weapon", name: '<script>evil()</script>', system: { equipped: true } }]
  };
  const cb = {
    id: "cb-e1",
    flags: { "warhammer-dbc": { turnBudget: { ap: 2, react: 1 } } }
  };

  // Player viewing non-owned enemy: NO numeric AP/React, NO action buttons, ONLY observable pills
  const hiddenState = collectCombatantRowState(actor, cb, { isActive: false, showDetails: false });
  const hiddenHtml = buildCombatantRowExtrasHtml(hiddenState, { canAct: false, isActive: false });
  assert.ok(!hiddenHtml.includes("whc-v2-budget"), "Enemy numeric AP/React must be hidden for non-GM players");
  assert.ok(!hiddenHtml.includes("data-whc-row-act"), "Action buttons must be hidden for non-owners");
  assert.ok(hiddenHtml.includes("Подавл."), "Observable condition pill must remain visible");
  assert.ok(hiddenHtml.includes("Горит"), "Burning pill must remain visible");
  assert.ok(hiddenHtml.includes("OW"), "Overwatch pill must remain visible");
  assert.ok(!hiddenHtml.includes("<img"), "Overwatch tooltip must escape HTML");

  // GM / Owner viewing active combatant: numeric AP/React + all 4 mini-buttons including next-turn
  const ownState = collectCombatantRowState(actor, cb, { isActive: true, showDetails: true });
  const ownHtml = buildCombatantRowExtrasHtml(ownState, { canAct: true, isActive: true });
  assert.ok(ownHtml.includes("whc-v2-budget"));
  assert.ok(ownHtml.includes('data-whc-row-act="quick-attack"'));
  assert.ok(ownHtml.includes('data-whc-row-act="dodge"'));
  assert.ok(ownHtml.includes('data-whc-row-act="sheet"'));
  assert.ok(ownHtml.includes('data-whc-row-act="next-turn"'));
  assert.ok(!ownHtml.includes("<script>"), "Weapon tooltip must escape HTML");

  // Inactive combatant does NOT get next-turn button
  const inactiveHtml = buildCombatantRowExtrasHtml(
    collectCombatantRowState(actor, cb, { isActive: false, showDetails: true }),
    { canAct: true, isActive: false }
  );
  assert.ok(!inactiveHtml.includes('data-whc-row-act="next-turn"'));
});

test("Tracker 2.0: bindCombatantRowHandlers delegates sheet & next-turn cleanly and prevents duplicate bindings", async () => {
  let listener = null;
  let sheetRendered = 0;
  let nextTurnCalled = 0;

  const hostEl = {
    addEventListener(_ev, fn, opts) {
      if (opts?.signal?.aborted) return;
      listener = fn;
    }
  };
  const rootEl = { querySelector: (sel) => (sel === "ol.combat-tracker" ? hostEl : null) };
  const actor = {
    id: "a1",
    name: "Инквизитор",
    isOwner: true,
    sheet: { render: () => { sheetRendered++; } }
  };
  const cb = { id: "c1", actor };
  const combat = {
    started: true,
    combatant: cb,
    combatants: new Map([["c1", cb]]),
    nextTurn: async () => { nextTurnCalled++; }
  };

  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: true } };
  try {
    bindCombatantRowHandlers(rootEl, combat);
    bindCombatantRowHandlers(rootEl, combat); // re-bind replaces cleanly

    const makeBtn = (act) => ({
      dataset: { whcRowAct: act },
      closest: (sel) => (sel.includes("combatant-id") ? { dataset: { combatantId: "c1" } } : null)
    });

    const sheetBtn = makeBtn("sheet");
    await listener({
      target: { closest: () => sheetBtn },
      preventDefault() {},
      stopPropagation() {}
    });
    assert.equal(sheetRendered, 1);

    const nextBtn = makeBtn("next-turn");
    await listener({
      target: { closest: () => nextBtn },
      preventDefault() {},
      stopPropagation() {}
    });
    assert.equal(nextTurnCalled, 1);
  } finally {
    globalThis.game = prevGame;
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  2. GM SWARM ATTACK & BATCH CONTROLS (gm-swarm.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("GM Swarm: computeSwarmVolleyPlan picks highest stat lead, computes mob bonus (+10/2, cap +30), and scales hits", () => {
  const mkCultist = (id, name, bs, ws, weapon) => ({
    id,
    name,
    actor: {
      id,
      name,
      system: { characteristics: { bs: { total: bs }, ws: { total: ws } } },
      items: weapon ? [weapon] : []
    }
  });

  const cultists = [
    mkCultist("c1", "Культист #1", 30, 35, { type: "weapon", name: "Автоган", system: { equipped: true, weaponClass: "basic", damage: "1d10+3", penetration: 0, damageType: "impact" } }),
    mkCultist("c2", "Культист #2", 32, 30, null),
    mkCultist("c3", "Чемпион культистов", 44, 48, { type: "weapon", name: "Хеллган", system: { equipped: true, weaponClass: "basic", damage: "1d10+4", penetration: 7, damageType: "energy" } }),
    mkCultist("c4", "Культист #4", 28, 30, null),
    mkCultist("c5", "Культист #5", 30, 30, null),
    mkCultist("c6", "Культист #6", 31, 30, null)
  ];

  // 6 attackers -> 5 assisting -> floor(5/2)*10 = +20 mob bonus
  const rangedPlan = computeSwarmVolleyPlan({ attackers: cultists, mode: "ranged", extraMod: 10 });
  assert.equal(rangedPlan.count, 6);
  assert.equal(rangedPlan.assistingCount, 5);
  assert.equal(rangedPlan.lead.name, "Чемпион культистов");
  assert.equal(rangedPlan.baseStat, 44);
  assert.equal(rangedPlan.mobBonus, 20);
  assert.equal(rangedPlan.threshold, 74); // 44 + 20 + 10
  assert.equal(rangedPlan.weaponName, "Хеллган");
  assert.equal(rangedPlan.damageFormula, "1d10+4");
  assert.equal(rangedPlan.penetration, 7);
  assert.equal(rangedPlan.damageType, "energy");

  // Hit scaling: 1 + floor(dos/2) + floor((count-1)/2), cap count*2
  assert.equal(computeSwarmVolleyHits(1, 6), 1 + 0 + 2); // 3 hits
  assert.equal(computeSwarmVolleyHits(4, 6), 1 + 2 + 2); // 5 hits
  assert.equal(computeSwarmVolleyHits(30, 6), 12); // capped at 6*2 = 12
  assert.equal(computeSwarmVolleyHits(0, 6), 0);

  // Mob bonus cap at +30 with 10 attackers (9 assisting -> floor(9/2)*10 = 40 -> capped 30)
  const bigMob = Array.from({ length: 10 }, (_, i) => mkCultist(`m${i}`, `Моб ${i}`, 30, 42, null));
  const meleePlan = computeSwarmVolleyPlan({ attackers: bigMob, mode: "melee" });
  assert.equal(meleePlan.statKey, "ws");
  assert.equal(meleePlan.mobBonus, 30);
  assert.equal(meleePlan.threshold, 72); // 42 + 30
});

test("GM Swarm: planBatchTokenVariation supports hash, roman, callsign and deterministic ±HP jitter (unlinked only)", () => {
  assert.equal(toRoman(4), "IV");
  assert.equal(toRoman(6), "VI");
  assert.equal(toRoman(14), "XIV");

  const mkTok = (id, name, maxHp, actorLink = false) => ({
    id,
    name,
    document: { id, uuid: `Scene.s1.Token.${id}`, name, actorLink },
    actor: { system: { wounds: { value: maxHp, max: maxHp } } }
  });

  const tokens = [
    mkTok("t1", "Культист #9", 10, false),
    mkTok("t2", "Культист", 10, false),
    mkTok("t3", "Культист", 20, true) // linked hero — HP must stay untouched!
  ];

  // Hash style with rng returning 0.0 (-15%), 1.0 (+15%)
  const seq = [0.0, 1.0];
  let si = 0;
  const hashPlan = planBatchTokenVariation(tokens, {
    baseName: "Культист",
    hpJitterPct: 15,
    numberStyle: "hash",
    rng: () => seq[si++ % seq.length]
  });
  assert.deepEqual(hashPlan.map(p => p.newName), ["Культист #1", "Культист #2", "Культист #3"]);
  assert.equal(hashPlan[0].newWoundsMax, 9); // round(10 * 0.85) = 9
  assert.equal(hashPlan[1].newWoundsMax, 12); // round(10 * 1.15) = 12
  assert.equal(hashPlan[2].newWoundsMax, 20); // linked untouched!
  assert.equal(hashPlan[2].deltaMax, 0);

  const romanPlan = planBatchTokenVariation(tokens, { baseName: "Гвардеец", numberStyle: "roman", hpJitterPct: 0 });
  assert.deepEqual(romanPlan.map(p => p.newName), ["Гвардеец I", "Гвардеец II", "Гвардеец III"]);

  const callsignPlan = planBatchTokenVariation(tokens, { baseName: "Разведчик", numberStyle: "callsign", hpJitterPct: 0 });
  assert.deepEqual(callsignPlan.map(p => p.newName), ["Разведчик Альфа", "Разведчик Бета", "Разведчик Гамма"]);
});

test("GM Swarm: executeSwarmVolley posts unified card with standard damage/dodge buttons & flags, and gates non-GM", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const posted = [];
  globalThis.ChatMessage = { create: async (data) => { posted.push(data); return data; } };

  const attackers = [
    { id: "a1", name: "Культист 1", actor: { id: "a1", uuid: "Actor.a1", name: "Культист 1", system: { characteristics: { bs: { total: 40 } } }, items: [] } },
    { id: "a2", name: "Культист 2", actor: { id: "a2", uuid: "Actor.a2", name: "Культист 2", system: { characteristics: { bs: { total: 40 } } }, items: [] } },
    { id: "a3", name: "Культист 3", actor: { id: "a3", uuid: "Actor.a3", name: "Культист 3", system: { characteristics: { bs: { total: 40 } } }, items: [] } }
  ];
  const targetToken = { document: { uuid: "Scene.s1.Token.tgt1", name: '<b>Сержант</b>' } };

  try {
    // Non-GM blocked
    globalThis.game = { user: { isGM: false } };
    const denied = await executeSwarmVolley({ attackers, targetToken });
    assert.equal(denied.ok, false);
    assert.equal(denied.reason, "gm-only");
    assert.equal(posted.length, 0);

    // GM succeeds: BS 40 + mob +10 = threshold 50; roll 18 => 4 DoS => 1 + floor(4/2) + floor(2/2) = 4 hits
    globalThis.game = { user: { isGM: true }, settings: { get: () => "publicroll" } };
    const rollsQueue = [18, 9, 11, 7, 13];
    let ri = 0;
    const res = await executeSwarmVolley({
      attackers,
      targetToken,
      mode: "ranged",
      weaponName: 'Автоган <script>x</script>',
      damageFormula: "1d10+3",
      penetration: 2,
      damageType: "impact",
      rollFn: () => rollsQueue[ri++]
    });
    assert.equal(res.ok, true);
    assert.equal(res.hitsCount, 4);
    assert.equal(posted.length, 1);
    const msg = posted[0];
    assert.ok(msg.content.includes("wh-dodge-btn"));
    assert.ok(msg.content.includes("wh-apply-dmg-btn"));
    assert.ok(msg.content.includes("wh-apply-all-btn"));
    assert.ok(msg.content.includes("wh-auto-resolve-btn"));
    assert.ok(!msg.content.includes("<script>"), "Weapon name must be escaped");
    assert.ok(!msg.content.includes("<b>Сержант</b>"), "Target name must be escaped");
    assert.deepEqual(msg.flags["warhammer-dbc"].targets, ["Scene.s1.Token.tgt1"]);
    assert.equal(msg.flags["warhammer-dbc"].attack.rofMode, "swarm");
    assert.equal(msg.flags["warhammer-dbc"].swarmVolley.hitsCount, 4);
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("GM Swarm: applyBatchDamageOrCondition & applyBatchTokenVariation update tokens cleanly", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  globalThis.game = { user: { isGM: true }, settings: { get: () => "publicroll" } };
  globalThis.ChatMessage = { create: async (d) => d };

  const actorPatches = [];
  const sceneBatches = [];
  const fakeScene = {
    updateEmbeddedDocuments: async (docName, list) => { sceneBatches.push({ docName, list }); }
  };
  const mkToken = (id, name, actorLink = false) => ({
    id,
    name,
    document: { id, uuid: `Scene.s1.Token.${id}`, name, actorLink, parent: fakeScene },
    actor: {
      id: `act-${id}`,
      name,
      system: { wounds: { value: 12, max: 12 }, conditions: {} },
      update: async (patch) => { actorPatches.push({ id, patch }); }
    }
  });

  try {
    const toks = [mkToken("t1", "Культист", false), mkToken("t2", "Культист", true)];
    const condRes = await applyBatchDamageOrCondition({
      tokens: toks,
      kind: "condition",
      conditionKey: "stunned",
      rounds: 2
    });
    assert.equal(condRes.ok, true);
    assert.equal(condRes.appliedCount, 2);
    assert.equal(actorPatches[0].patch["system.conditions.stunned"], true);
    assert.equal(actorPatches[0].patch["system.conditions.stunnedRounds"], 2);

    actorPatches.length = 0;
    const varRes = await applyBatchTokenVariation(toks, {
      baseName: "Еретик",
      numberStyle: "roman",
      hpJitterPct: 20,
      rng: () => 1.0
    });
    assert.equal(varRes.ok, true);
    assert.equal(varRes.updatedCount, 2);
    assert.equal(varRes.hpUpdatedCount, 1); // only unlinked t1
    assert.equal(sceneBatches.length, 1);
    assert.deepEqual(sceneBatches[0].list, [
      { _id: "t1", name: "Еретик I" },
      { _id: "t2", name: "Еретик II" }
    ]);
    assert.equal(actorPatches.length, 1);
    assert.equal(actorPatches[0].id, "t1");
    assert.equal(actorPatches[0].patch["system.wounds.max"], 14);
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

// ═════════════════════════════════════════════════════════════════════════════
//  3. COMBAT TELEMETRY / РАЗБОР СРАЖЕНИЯ (combat-telemetry.mjs)
// ═════════════════════════════════════════════════════════════════════════════

test("Combat Telemetry: parseChatMessageForTelemetry extracts attack, damage/crit/kill, dodge, parry, fate cards", () => {
  // 1) Attack card with 2 hits & ammo
  const atkEvent = parseChatMessageForTelemetry({
    speaker: { actor: "pc1", alias: "Брат Торк" },
    flags: { "warhammer-dbc": { attack: { actorId: "pc1", hit: true, rofMode: "semi", weaponName: "Болтер" } } },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Болтер</div>
      <span class="roll-ammo-spent">(израсходовано: 3)</span>
      <div class="roll-outcome"><span class="roll-success">Попадание — 3 Успеха (2 попадания)</span></div>
      <button class="wh-apply-dmg-btn" data-damage="14">1</button>
      <button class="wh-apply-dmg-btn" data-damage="11">2</button>
    </div>`
  });
  assert.equal(atkEvent.type, "attack");
  assert.equal(atkEvent.actorId, "pc1");
  assert.equal(atkEvent.hits, 2);
  assert.equal(atkEvent.ammoSpent, 3);

  // 2) Damage applied card with critical kill
  const dmgEvent = parseChatMessageForTelemetry({
    flags: { "warhammer-dbc": { damageHandled: true } },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Урон → Культист #1</div>
      <div class="roll-damage-meta">Источник: <b>Брат Торк</b> (Болтер) · Место: <b>Голова</b> · Урон: <b>24</b></div>
      <span class="roll-hit-dmg roll-hit-dmg-bad">18</span>
      <div class="dmg-critical-block"><b>Критический урон</b> · цель погибает на месте!</div>
    </div>`
  });
  assert.equal(dmgEvent.type, "damage");
  assert.equal(dmgEvent.attackerName, "Брат Торк");
  assert.equal(dmgEvent.targetName, "Культист #1");
  assert.equal(dmgEvent.weaponName, "Болтер");
  assert.equal(dmgEvent.damage, 18);
  assert.equal(dmgEvent.isCrit, true);
  assert.equal(dmgEvent.isKill, true);

  // 3) Dodge success
  const dodgeEvent = parseChatMessageForTelemetry({
    speaker: { actor: "pc2", alias: "Сестра Аделия" },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Уклонение — Сестра Аделия</div>
      <div class="roll-outcome"><span class="roll-success">Уклонение успешно — 2 Успеха!</span></div>
    </div>`
  });
  assert.equal(dodgeEvent.type, "dodge");
  assert.equal(dodgeEvent.success, true);

  // 4) Parry success
  const parryEvent = parseChatMessageForTelemetry({
    speaker: { actor: "pc2", alias: "Сестра Аделия" },
    content: `<div class="wh-roll-result">
      <div class="roll-header">Парирование — Сестра Аделия</div>
      <div class="roll-outcome"><span class="roll-success">Парирование успешно — 1 Успех!</span></div>
    </div>`
  });
  assert.equal(parryEvent.type, "parry");
  assert.equal(parryEvent.success, true);

  // 5) Fate spend (vs pure restoration ignored)
  const fateEvent = parseChatMessageForTelemetry({
    speaker: { actor: "pc1", alias: "Брат Торк" },
    content: `<div class="wh-roll-result"><div class="roll-header">Переброс за Судьбу</div><div>Потрачено Очко Судьбы</div></div>`
  });
  assert.equal(fateEvent.type, "fate");
  assert.equal(fateEvent.amount, 1);

  const restoreIgnored = parseChatMessageForTelemetry({
    speaker: { actor: "pc1", alias: "Брат Торк" },
    content: `<div class="wh-roll-result"><div class="roll-header">Очки Судьбы восстановлены</div></div>`
  });
  assert.equal(restoreIgnored, null);

  // 6) Own telemetry message ignored to prevent infinite loop
  const selfIgnored = parseChatMessageForTelemetry({
    flags: { "warhammer-dbc": { combatTelemetryPost: true } },
    content: `<div class="wh-roll-result"><div class="roll-header">Урон → Кто-то</div></div>`
  });
  assert.equal(selfIgnored, null);
});

test("Combat Telemetry: recordTelemetryEvent + buildCombatTelemetrySummary compute leaderboards, awards & recap text", () => {
  let st = createEmptyTelemetry({ combatId: "c-42", sceneName: "Храм Машин", startedAt: 1000 });
  const before = st;

  st = recordTelemetryEvent(st, [
    { type: "participant", actorId: "pc1", name: "Брат Торк", actorType: "character", isPC: true },
    { type: "participant", actorId: "pc2", name: "Сестра Аделия", actorType: "character", isPC: true },
    { type: "round", round: 3 },
    { type: "attack", actorId: "pc1", actorName: "Брат Торк", weaponName: "Болтер", hit: true, hits: 2, ammoSpent: 4 },
    { type: "damage", attackerName: "Брат Торк", targetName: "Культист #1", weaponName: "Болтер", damage: 22, isCrit: true, isKill: true },
    { type: "damage", attackerName: "Брат Торк", targetName: "Культист #2", weaponName: "Цепной меч", damage: 9, isCrit: false, isKill: false },
    { type: "damage", attackerName: "Культист #2", targetName: "Сестра Аделия", weaponName: "Автоган", damage: 14, isCrit: false, isKill: false },
    { type: "dodge", actorId: "pc2", actorName: "Сестра Аделия", success: true },
    { type: "parry", actorId: "pc2", actorName: "Сестра Аделия", success: true },
    { type: "fate", actorId: "pc1", actorName: "Брат Торк", amount: 1 }
  ]);

  // Immutable check
  assert.equal(before.eventsCount, 0);
  assert.equal(st.rounds, 3);
  assert.equal(st.actors.pc1.damageDealt, 31);
  assert.equal(st.actors.pc1.maxSingleHit, 22);
  assert.equal(st.actors.pc1.topWeapon, "Болтер"); // 22 > 9
  assert.equal(st.actors.pc1.kills, 1);
  assert.equal(st.actors.pc1.ammoSpent, 4);
  assert.equal(st.actors.pc1.fateSpent, 1);

  const summary = buildCombatTelemetrySummary(st);
  assert.equal(summary.totalRounds, 3);
  assert.equal(summary.totalDamage, 45);
  assert.equal(summary.totalEvades, 2);
  assert.equal(summary.totalCrits, 1);
  assert.equal(summary.totalKills, 1);
  assert.equal(summary.mvpDamage.name, "Брат Торк");
  assert.equal(summary.tank.name, "Культист #1"); // 22 > 14
  assert.equal(summary.untouchable.name, "Сестра Аделия");
  assert.equal(summary.deadliestCrit.name, "Брат Торк");
  assert.ok(summary.recapText.includes("Храм Машин"));
  assert.ok(summary.recapText.includes("Брат Торк"));
});

test("Combat Telemetry: postTelemetryToChat & exportTelemetryToRecap integrate cleanly with ChatMessage & session-recap", async () => {
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  const store = new Map([[`warhammer-dbc.${SESSION_RECAP_SETTING}`, defaultRecapState(5000)]]);
  const chatPosts = [];

  globalThis.game = {
    user: { isGM: true },
    settings: {
      get: (ns, key) => store.get(`${ns}.${key}`),
      set: async (ns, key, val) => { store.set(`${ns}.${key}`, val); }
    }
  };
  globalThis.ChatMessage = { create: async (data) => { chatPosts.push(data); return data; } };

  try {
    let rep = createEmptyTelemetry({ id: "rep1", sceneName: "Доки <script>x</script>", startedAt: 1000 });
    rep = recordTelemetryEvent(rep, { type: "damage", attackerName: "Маркус", targetName: "Орк", weaponName: "Мельта", damage: 28, isCrit: true, isKill: true });
    rep.endedAt = 121000;

    await postTelemetryToChat(rep);
    assert.equal(chatPosts.length, 1);
    assert.equal(chatPosts[0].flags["warhammer-dbc"].combatTelemetryPost, true);
    assert.ok(chatPosts[0].content.includes("wh-open-telemetry-btn"));
    assert.ok(!chatPosts[0].content.includes("<script>"), "Chat post must escape scene name");

    const updatedRecap = await exportTelemetryToRecap(rep);
    assert.equal(updatedRecap.entries.length, 1);
    assert.equal(updatedRecap.entries[0].category, "combat");
    assert.ok(updatedRecap.entries[0].title.includes("Разбор сражения"));
    assert.ok(updatedRecap.entries[0].detail.includes("Маркус"));
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("Combat Telemetry: registerCombatTelemetry exports lifecycle hook wiring (setting + history cap)", async () => {
  assert.equal(TELEMETRY_SETTING, "combatTelemetryHistory");
  assert.equal(MAX_TELEMETRY_HISTORY, 8);
  assert.equal(typeof registerCombatTelemetry, "function");
});

// ═════════════════════════════════════════════════════════════════════════════
//  4. ARCHITECTURAL & HARDENING INVARIANTS (Block 1)
// ═════════════════════════════════════════════════════════════════════════════

test("Block 1 architectural invariants: line caps, < 260 LOC HBS, zero triple-stache, zero Cyrillic \\b/\\w, dark Reliquary CSS", () => {
  const lineCount = (rel) => fs.readFileSync(path.join(root, rel), "utf8").split(/\r?\n/).length;

  assert.ok(lineCount("module/combat/tracker-v2-rows.mjs") <= 450, "tracker-v2-rows.mjs must stay <= 450 lines");
  assert.ok(lineCount("module/combat/tracker.mjs") <= 720, "tracker.mjs must stay <= 720 lines");
  assert.ok(lineCount("module/apps/gm-swarm.mjs") <= 650, "gm-swarm.mjs must stay <= 650 lines");
  assert.ok(lineCount("module/apps/combat-telemetry.mjs") <= 650, "combat-telemetry.mjs must stay <= 650 lines");

  for (const hbsRel of ["templates/apps/gm-swarm.hbs", "templates/apps/combat-telemetry.hbs"]) {
    const txt = fs.readFileSync(path.join(root, hbsRel), "utf8");
    const loc = txt.split(/\r?\n/).length;
    assert.ok(loc < 260, `${hbsRel} must be strictly < 260 LOC (got ${loc})`);
    assert.ok(!txt.includes("{{{"), `${hbsRel} must NOT use raw triple-stache {{{...}}}`);
  }

  // Zero Cyrillic \b or \w regexes in all Block 1 .mjs files
  const CYR_WORD_BOUNDARY_RE = /\/[^\n/]*(?:\\[bBwW][^\n/]*[а-яёА-ЯЁ]|[а-яёА-ЯЁ][^\n/]*\\[bBwW])[^\n/]*\//;
  for (const mjsRel of [
    "module/combat/tracker-v2-rows.mjs",
    "module/combat/tracker.mjs",
    "module/apps/gm-swarm.mjs",
    "module/apps/combat-telemetry.mjs"
  ]) {
    const src = fs.readFileSync(path.join(root, mjsRel), "utf8");
    assert.ok(!CYR_WORD_BOUNDARY_RE.test(src), `${mjsRel} must not use Cyrillic \\b or \\w regexes`);
  }

  // Zero combat -> apps / sheets / boot / seed imports in tracker files
  for (const combatRel of ["module/combat/tracker-v2-rows.mjs", "module/combat/tracker.mjs"]) {
    const src = fs.readFileSync(path.join(root, combatRel), "utf8");
    assert.ok(!/from\s+["'][^"']*(?:apps|sheets|boot|seed)\//.test(src), `${combatRel} must not import from apps/sheets/boot/seed`);
  }

  // Tracker wires GM bar buttons via global API
  const trackerSrc = fs.readFileSync(path.join(root, "module/combat/tracker.mjs"), "utf8");
  assert.ok(trackerSrc.includes('data-whc-gm="swarm"'));
  assert.ok(trackerSrc.includes('data-whc-gm="telemetry"'));
  assert.ok(trackerSrc.includes("openGmSwarmDialog"));
  assert.ok(trackerSrc.includes("openCombatTelemetry"));

  // Both AppV2 files import decorateCogFrame from ../sheets/v2/cog-chrome.mjs
  for (const appRel of ["module/apps/gm-swarm.mjs", "module/apps/combat-telemetry.mjs"]) {
    const src = fs.readFileSync(path.join(root, appRel), "utf8");
    assert.ok(src.includes('from "../sheets/v2/cog-chrome.mjs"'), `${appRel} must import decorateCogFrame from cog-chrome.mjs`);
  }

  // Reliquary dark obsidian + forged brass CSS with zero white backgrounds
  for (const cssRel of ["styles/ui/gm-swarm.css", "styles/ui/combat-telemetry.css"]) {
    const css = fs.readFileSync(path.join(root, cssRel), "utf8");
    assert.ok(css.includes("#0c1012"), `${cssRel} must use Reliquary obsidian #0c1012`);
    assert.ok(css.includes("#b6914c"), `${cssRel} must use Reliquary brass #b6914c`);
    assert.ok(!/background(?:-color)?\s*:\s*(?:#fff(?:fff)?\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(css), `${cssRel} must have zero white backgrounds`);
  }
});
