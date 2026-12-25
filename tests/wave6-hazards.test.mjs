// tests/wave6-hazards.test.mjs
// Комплексные тесты Wave 6B: гравитация сцены, множитель веса нагрузки,
// калькулятор падения (Catfall / Acrobatics / Surface / Size / Protective X / Prone),
// трекер кислорода/удушья и кликабельные карточки TacticalHazardBehavior (environmental: true).

import test from "node:test";
import assert from "node:assert/strict";

import {
  GRAVITY_MIN,
  GRAVITY_MAX,
  FALL_SURFACES,
  getSceneGravity,
  computeGravityWeightFactor,
  actorHasCatfall,
  calculateFallDamage,
  applyFallToActor,
  showFallingCalculatorDialog,
  detectActorAirSupply,
  getOxygenState,
  startOxygenTracking,
  tickActorOxygenEndOfTurn,
  refillActorOxygen,
  stopOxygenTracking,
  resolveHazardCardAction
} from "../module/combat/environment-hazards.mjs";
import {
  evaluateHazardForActor,
  buildHazardCardHtml
} from "../module/regions/tactical-regions.mjs";
import { prepareEncumbranceAndMovement } from "../module/data/derived/character/encumbrance-movement.mjs";

function makeActor(overrides = {}) {
  const flags = structuredClone(overrides.flags || { "warhammer-dbc": {} });
  const items = structuredClone(overrides.items || []);
  const system = structuredClone({
    wounds: { value: 16, max: 16, critical: 0, firstAidUsed: false },
    fatigue: { value: 0, max: 8 },
    size: 0,
    sizeTotal: 0,
    conditions: {
      prone: false,
      burning: false,
      poisoned: false,
      radiation: false,
      unconscious: false
    },
    characteristics: {
      ws: { total: 40, bonus: 4 },
      bs: { total: 40, bonus: 4 },
      s:  { total: 40, bonus: 4 },
      t:  { total: 40, bonus: 4 },
      ag: { total: 40, bonus: 4 },
      wp: { total: 40, bonus: 4 }
    },
    absorption: {
      toughnessBonus: 4,
      head: 8, body: 8, leftArm: 8, rightArm: 8, leftLeg: 8, rightLeg: 8,
      armorOnly: { head: 4, body: 4, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4 },
      envProtective: 0
    },
    encumbrance: { current: 0, max: 0 },
    movement: {},
    ...(overrides.system || {})
  });
  const actor = {
    id: overrides.id || "haz-act-1",
    uuid: overrides.uuid || "Actor.haz-act-1",
    name: overrides.name || "Гвардеец Кадии",
    type: overrides.type || "character",
    isOwner: overrides.isOwner ?? true,
    system,
    items,
    flags,
    statuses: new Set(),
    effects: [],
    getFlag(scope, key) {
      return flags?.[scope]?.[key];
    },
    async setFlag(scope, key, val) {
      flags[scope] ??= {};
      flags[scope][key] = structuredClone(val);
    },
    async unsetFlag(scope, key) {
      if (flags[scope]) delete flags[scope][key];
    },
    async update(patch) {
      for (const [pathKey, val] of Object.entries(patch || {})) {
        const parts = pathKey.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = structuredClone(val);
      }
      return actor;
    }
  };
  return actor;
}

function withChatStub(fn) {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const messages = [];
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "Система" }),
    async create(data) {
      messages.push(data);
      return data;
    }
  };
  globalThis.game = {
    user: { id: "gm1", isGM: true },
    settings: { get: () => "publicroll" },
    combat: null
  };
  return Promise.resolve()
    .then(() => fn(messages))
    .finally(() => {
      globalThis.ChatMessage = prevChat;
      globalThis.game = prevGame;
    });
}

// ── 1. Scene Gravity & Weight Multiplier ─────────────────────────────────────

test("getSceneGravity reads direct & env flags, handles explicit 0G, and clamps to [0.05, 5.0]", () => {
  assert.equal(getSceneGravity(null), 1.0);
  assert.equal(getSceneGravity({ flags: {} }), 1.0);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: 0 } } }), 0);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: "0" } } }), 0);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: 0.01 } } }), GRAVITY_MIN);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: 9.5 } } }), GRAVITY_MAX);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: 1.8 } } }), 1.8);
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: "not-a-number" } } }), 1.0);
  assert.equal(getSceneGravity({
    getFlag(ns, key) { return ns === "warhammer-dbc" && key === "gravity" ? 2.5 : undefined; }
  }), 2.5);
  // Fallback to EnvironmentApp scene.flags["warhammer-dbc"].env.gravity
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { env: { gravity: 0.4 } } } }), 0.4);
  // Direct gravity flag takes precedence over env.gravity
  assert.equal(getSceneGravity({ flags: { "warhammer-dbc": { gravity: 2.0, env: { gravity: 0.4 } } } }), 2.0);
});

test("computeGravityWeightFactor reports exact multipliers and movement/jump notes", () => {
  const zero = computeGravityWeightFactor(0);
  assert.equal(zero.weightFactor, 0);
  assert.equal(zero.factor, 0);
  assert.equal(zero.isZeroG, true);
  assert.match(zero.gravityLabel, /0G/);

  const low = computeGravityWeightFactor(0.5);
  assert.equal(low.weightFactor, 0.5);
  assert.equal(low.isLowG, true);
  assert.equal(low.noRunWithoutVoidfarer, true);
  assert.equal(low.jumpMultiplier, 2);
  assert.match(low.gravityLabel, /0\.5G/);

  const norm = computeGravityWeightFactor(1.0);
  assert.equal(norm.weightFactor, 1);
  assert.equal(norm.kind, "normal");

  const high = computeGravityWeightFactor(2.5);
  assert.equal(high.weightFactor, 2.5);
  assert.equal(high.isHighG, true);
  assert.match(high.gravityLabel, /2\.5G/);
});

test("prepareEncumbranceAndMovement applies scene gravity multiplier to carriedWeight and exposes gravityG/baseWeight", () => {
  const buildCtx = (scene) => {
    const items = [
      { id: "g1", name: "Тяжёлый груз", type: "gear", system: { weight: 30, quantity: 1 } },
      { id: "g2", name: "Боеприпасы", type: "ammo", system: { weight: 2, quantity: 5 } }
    ];
    const actor = makeActor({ items });
    const system = actor.system;
    const chars = { s: { bonus: 4 }, t: { bonus: 4 }, ag: { bonus: 4 } };
    const buckets = { trait: [], talent: [], mutation: [], implant: [] };
    return {
      actor,
      system,
      items,
      itemsById: new Map(items.map(i => [i.id, i])),
      buckets,
      chars,
      tb: 4,
      armorModFxByArmor: new Map(),
      armorCarrySBonus: 0,
      armorSize: null,
      armorNoRun: false,
      armorNoMove: false,
      armorModFlyer: 0,
      traitSizeMod: 0,
      traitSizeCategory: null,
      traitSizeMin: null,
      traitSpeedMod: 0,
      traitInitMod: 0,
      itemFlyerRating: 0,
      psyFlyerRating: 0,
      hrAstartes: {},
      scene
    };
  };

  // Normal 1G: 30 + 2*5 = 40 kg (under max carry 56 kg for S.b+T.b=8 -> spd 4)
  const ctx1G = buildCtx({ flags: { "warhammer-dbc": { gravity: 1 } } });
  prepareEncumbranceAndMovement(ctx1G);
  assert.equal(ctx1G.system.encumbrance.baseWeight, 40);
  assert.equal(ctx1G.system.encumbrance.gravityG, 1);
  assert.equal(ctx1G.system.encumbrance.current, 40);
  assert.equal(ctx1G.system.movement.spd, 4);

  // High gravity 2G: 40 * 2 = 80 kg (> max carry 56 kg -> overweight penalty -1 SPD!)
  const ctx2G = buildCtx({ flags: { "warhammer-dbc": { gravity: 2 } } });
  prepareEncumbranceAndMovement(ctx2G);
  assert.equal(ctx2G.system.encumbrance.baseWeight, 40);
  assert.equal(ctx2G.system.encumbrance.gravityG, 2);
  assert.equal(ctx2G.system.encumbrance.current, 80);
  assert.equal(ctx2G.system.movement.spd, 3);

  // Low gravity 0.5G: 40 * 0.5 = 20 kg
  const ctxLow = buildCtx({ flags: { "warhammer-dbc": { gravity: 0.5 } } });
  prepareEncumbranceAndMovement(ctxLow);
  assert.equal(ctxLow.system.encumbrance.baseWeight, 40);
  assert.equal(ctxLow.system.encumbrance.gravityG, 0.5);
  assert.equal(ctxLow.system.encumbrance.current, 20);

  // Zero-G: 0 kg carried weight, baseWeight preserved
  const ctx0G = buildCtx({ flags: { "warhammer-dbc": { gravity: 0 } } });
  prepareEncumbranceAndMovement(ctx0G);
  assert.equal(ctx0G.system.encumbrance.baseWeight, 40);
  assert.equal(ctx0G.system.encumbrance.gravityG, 0);
  assert.equal(ctx0G.system.encumbrance.current, 0);
});

// ── 2. Falling Calculator ────────────────────────────────────────────────────

test("calculateFallDamage handles gravity, Catfall auto-detect, Acrobatics DoS, Size, and surfaces", () => {
  const stdActor = makeActor({ system: { sizeTotal: 0, characteristics: { ag: { total: 40, bonus: 4 } } } });
  const catfallActor = makeActor({
    system: { sizeTotal: 0, characteristics: { ag: { total: 45, bonus: 4 } } },
    items: [{ id: "t1", name: "Кошачье Приземление", type: "talent", system: {} }]
  });
  assert.equal(actorHasCatfall(stdActor), false);
  assert.equal(actorHasCatfall(catfallActor), true);

  // Basic 10m fall at 1G
  const base = calculateFallDamage({ heightM: 10, gravityG: 1, actor: stdActor });
  assert.equal(base.effectiveHeight, 10);
  assert.equal(base.damageFormula, "1d10+10");
  assert.equal(base.damageType, "impact");
  assert.equal(base.environmental, true);
  assert.equal(base.safeLanding, false);

  // 2G doubles height (10m -> 20m); 0G is safe landing
  const hiG = calculateFallDamage({ heightM: 10, gravityG: 2, actor: stdActor });
  assert.equal(hiG.effectiveHeight, 20);
  assert.equal(hiG.damageFormula, "1d10+20");

  const zeroG = calculateFallDamage({ heightM: 25, gravityG: 0, actor: stdActor });
  assert.equal(zeroG.safeLanding, true);
  assert.equal(zeroG.damageFormula, "0");

  // Without Catfall: 2 × acrobaticsDoS reduction (10m - 2*2 = 6m)
  const acro = calculateFallDamage({ heightM: 10, gravityG: 1, actor: stdActor, acrobaticsDoS: 2 });
  assert.equal(acro.heightReduction, 4);
  assert.equal(acro.effectiveHeight, 6);
  assert.equal(acro.damageFormula, "1d10+6");

  // With Catfall (Ag.b 4) + 1 DoS: reduces by 4 + 4*1 = 8m (10m -> 2m)
  const cat1 = calculateFallDamage({ heightM: 10, gravityG: 1, actor: catfallActor, acrobaticsDoS: 1 });
  assert.equal(cat1.hasCatfall, true);
  assert.equal(cat1.heightReduction, 8);
  assert.equal(cat1.effectiveHeight, 2);
  assert.equal(cat1.damageFormula, "1d10+2");

  // Catfall completely negates 4m fall -> safe landing
  const catSafe = calculateFallDamage({ heightM: 4, gravityG: 1, actor: catfallActor, acrobaticsDoS: 0 });
  assert.equal(catSafe.safeLanding, true);
  assert.equal(catSafe.damageFormula, "0");

  // Size adjustments (+2 Large, -1 Small)
  const big = calculateFallDamage({ heightM: 10, gravityG: 1, size: 2 });
  assert.equal(big.flatBonus, 12);
  assert.equal(big.damageFormula, "1d10+12");

  const small = calculateFallDamage({ heightM: 10, gravityG: 1, size: -1 });
  assert.equal(small.flatBonus, 9);
  assert.equal(small.damageFormula, "1d10+9");

  // Surface modifiers: soft (-3), spikes (+3), metal (+3), water (÷2)
  assert.equal(FALL_SURFACES.soft.damageMod, -3);
  assert.equal(calculateFallDamage({ heightM: 10, gravityG: 1, surface: "soft" }).damageFormula, "1d10+7");
  assert.equal(calculateFallDamage({ heightM: 10, gravityG: 1, surface: "spikes" }).damageFormula, "1d10+13");
  assert.equal(calculateFallDamage({ heightM: 10, gravityG: 1, surface: "metal" }).damageFormula, "1d10+13");
  const water = calculateFallDamage({ heightM: 10, gravityG: 1, surface: "water" });
  assert.equal(water.surfaceMult, 0.5);
  assert.equal(water.damageFormula, "floor((1d10+10)/2)");
  assert.equal(water.expectedMin, 5);
  assert.equal(water.expectedMax, 10);
});

test("applyFallToActor activates Protective (X) via environmental:true and applies prone on unsoaked damage", async () => {
  await withChatStub(async (messages) => {
    // Actor with AP 4 + T.b 4 = 8 base soak, plus Protective (4) => 12 soak vs environmental fall!
    const actor = makeActor({
      system: {
        wounds: { value: 16, max: 16, critical: 0 },
        absorption: {
          toughnessBonus: 4,
          rightLeg: 8, leftLeg: 8, body: 8,
          armorOnly: { rightLeg: 4, leftLeg: 4, body: 4 },
          envProtective: 4
        }
      }
    });

    // Fall 10m, 1G, forced d10 = 6 => rawDamage = 16.
    // With environmental:true -> Protective (4) adds +4 AP => total soak = 4 + 4 + 4 = 12 => netDamage = 4!
    const res = await applyFallToActor(actor, { heightM: 10, gravityG: 1, forcedRoll: 6 });
    assert.equal(res.ok, true);
    assert.equal(res.rawDamage, 16);
    assert.equal(res.netDamage, 4, "Protective (4) must add +4 soak because fall passes environmental: true");
    assert.equal(actor.system.wounds.value, 12);
    assert.equal(res.proneApplied, true);
    assert.equal(actor.system.conditions.prone, true);
    assert.ok(messages.some(m => String(m.content || "").includes("Protective (4)")));

    // Fully soaked fall (3m, d10 = 5 => raw 8 <= 12 soak) -> 0 net damage, no prone
    const actor2 = makeActor({
      system: {
        wounds: { value: 16, max: 16, critical: 0 },
        absorption: {
          toughnessBonus: 4,
          rightLeg: 8,
          armorOnly: { rightLeg: 4 },
          envProtective: 4
        }
      }
    });
    const soaked = await applyFallToActor(actor2, { heightM: 3, gravityG: 1, forcedRoll: 5 });
    assert.equal(soaked.netDamage, 0);
    assert.equal(soaked.proneApplied, false);
    assert.equal(actor2.system.conditions.prone, false);
  });
});

test("showFallingCalculatorDialog constructs a safe WhDialog with XSS-escaped content", () => {
  const prevFoundry = globalThis.foundry;
  let capturedCfg = null;
  class FakeDialogV2 {
    constructor(cfg) { this.config = cfg; capturedCfg = cfg; this.rendered = false; }
    render() { this.rendered = true; return this; }
  }
  globalThis.foundry = { applications: { api: { DialogV2: FakeDialogV2 } } };
  try {
    const xssActor = makeActor({ name: '<img src=x onerror="alert(1)">' });
    const dlg = showFallingCalculatorDialog(xssActor, { gravityG: 1.5 });
    assert.ok(dlg);
    assert.ok(capturedCfg);
    assert.ok(!capturedCfg.content.includes("<img"));
    assert.ok(capturedCfg.content.includes('value="1.5"'));
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

// ── 3. Suffocation & Oxygen Tracker ──────────────────────────────────────────

test("detectActorAirSupply auto-detects Void/Power (120m), Sealed (60m), helmetOff, and unsealed T.b", () => {
  const powerActor = makeActor({
    items: [{ id: "a1", name: "Силовая броня Mk VII", type: "armor", system: { equipped: true, armorType: "power", helmetOff: false } }]
  });
  const powerSupply = detectActorAirSupply(powerActor);
  assert.equal(powerSupply.sealed, true);
  assert.equal(powerSupply.voidMode, true);
  assert.equal(powerSupply.defaultMinutes, 120);
  assert.equal(powerSupply.defaultRounds, 1200);

  // Power armor with helmetOff falls back to unsealed holding breath (T.b = 4)
  const noHelmActor = makeActor({
    items: [{ id: "a2", name: "Силовая броня Mk VII", type: "armor", system: { equipped: true, armorType: "power", helmetOff: true } }]
  });
  const noHelmSupply = detectActorAirSupply(noHelmActor);
  assert.equal(noHelmSupply.sealed, false);
  assert.equal(noHelmSupply.voidMode, false);
  assert.equal(noHelmSupply.defaultRounds, 4);

  const sealedActor = makeActor({
    items: [{ id: "a3", name: "Панцирь герметичный", type: "armor", system: { equipped: true, armorType: "carapace", properties: ["sealed"] } }]
  });
  const sealedSupply = detectActorAirSupply(sealedActor);
  assert.equal(sealedSupply.sealed, true);
  assert.equal(sealedSupply.voidMode, false);
  assert.equal(sealedSupply.defaultMinutes, 60);

  const bareActor = makeActor({ system: { characteristics: { t: { total: 55, bonus: 5 } } } });
  const bareSupply = detectActorAirSupply(bareActor);
  assert.equal(bareSupply.sealed, false);
  assert.equal(bareSupply.tb, 5);
});

test("oxygen tracker ticks down, enters escalating suffocation T-10*(n-1), adds fatigue on fail, and refills cleanly", async () => {
  const actor = makeActor({
    system: {
      fatigue: { value: 0, max: 3 },
      characteristics: { t: { total: 40, bonus: 4 }, wp: { total: 30, bonus: 3 } }
    }
  });

  // Start unsealed tracking with 2 rounds of breath
  const started = await startOxygenTracking(actor, { maxRounds: 2, sealed: false, voidMode: false });
  assert.equal(started.ok, true);
  assert.deepEqual(
    { active: started.state.active, cur: started.state.cur, max: started.state.max, unit: started.state.unit },
    { active: true, cur: 2, max: 2, unit: "rounds" }
  );

  // Turn 1: cur 2 -> 1 (not suffocating)
  const t1 = await tickActorOxygenEndOfTurn(actor);
  assert.equal(t1.ticked, true);
  assert.equal(t1.suffocating, false);
  assert.equal(t1.cur, 1);
  assert.equal(t1.fatigueGain, 0);
  assert.equal(t1.lines.length, 1);

  // Turn 2: cur 1 -> 0 -> suffocation round 1, T+0 (thr 40); roll 35 => pass, 0 fatigue
  const t2 = await tickActorOxygenEndOfTurn(actor, { forcedRoll: 35 });
  assert.equal(t2.ticked, true);
  assert.equal(t2.suffocating, true);
  assert.equal(t2.cur, 0);
  assert.equal(t2.suffocationRounds, 1);
  assert.equal(t2.testResult.threshold, 40);
  assert.equal(t2.testResult.success, true);
  assert.equal(t2.fatigueGain, 0);

  // Turn 3: cur 0 -> suffocation round 2, T-10 (thr 30); roll 50 => fail, +1 Fatigue
  const t3 = await tickActorOxygenEndOfTurn(actor, { forcedRoll: 50 });
  assert.equal(t3.suffocating, true);
  assert.equal(t3.suffocationRounds, 2);
  assert.equal(t3.testResult.threshold, 30);
  assert.equal(t3.testResult.success, false);
  assert.equal(t3.fatigueGain, 1);
  assert.equal(actor.system.fatigue.value, 1);

  // Turn 4: suffocation round 3, T-20 (thr 20); roll 60 => fail, +1 Fatigue (total 2)
  const t4 = await tickActorOxygenEndOfTurn(actor, { forcedRoll: 60 });
  assert.equal(t4.suffocationRounds, 3);
  assert.equal(t4.testResult.threshold, 20);
  assert.equal(t4.fatigueGain, 1);
  assert.equal(actor.system.fatigue.value, 2);

  // Refill resets cur to max and clears suffocationRounds
  const refilled = await refillActorOxygen(actor);
  assert.equal(refilled.ok, true);
  assert.equal(getOxygenState(actor).cur, 2);
  assert.equal(getOxygenState(actor).suffocationRounds, 0);

  // Stop tracking -> end of turn does nothing
  await stopOxygenTracking(actor);
  const idle = await tickActorOxygenEndOfTurn(actor);
  assert.equal(idle.ticked, false);
  assert.equal(idle.lines.length, 0);
});

// ── 4. Clickable TacticalHazardBehavior Cards & resolveHazardCardAction ──────

test("buildHazardCardHtml emits clickable .wh-hazard-roll-btn with data-environmental=1 and escapes XSS", () => {
  const actor = makeActor({ id: "a9", uuid: "Actor.a9", name: '<b>"Игрок"</b>' });
  const evalRes = evaluateHazardForActor(
    actor,
    { hazardKind: "fire", severity: 3, testMod: -10, damageFormula: "1d10+2", penetration: 2, label: '<script>x</script>' },
    "Зона огня"
  );
  const html = buildHazardCardHtml(actor, evalRes, 'Вход <img src=x>');

  assert.ok(html.includes('class="wh-hazard-roll-btn"'));
  assert.ok(html.includes('data-hazard-action="resist"'));
  assert.ok(html.includes('data-hazard-action="damage"'));
  assert.ok(html.includes('data-environmental="1"'));
  assert.ok(html.includes('data-test-char="ag"'));
  assert.ok(html.includes('data-test-mod="-10"'));
  assert.ok(html.includes('data-damage="1d10+2"'));
  assert.ok(html.includes('data-penetration="2"'));
  assert.ok(html.includes('data-condition="burning"'));
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes('<b>"Игрок"</b>'));

  // Protected actor receives no roll buttons
  const sealedActor = makeActor({
    items: [{ id: "pa1", name: "Силовая броня", type: "armor", system: { equipped: true, armorType: "power" } }]
  });
  const sealedEval = evaluateHazardForActor(sealedActor, { hazardKind: "vacuum", severity: 4, damageFormula: "1d10" }, "Вакуум");
  const sealedHtml = buildHazardCardHtml(sealedActor, sealedEval);
  assert.ok(!sealedHtml.includes("wh-hazard-roll-btn"));
  assert.ok(sealedHtml.includes("Защищён"));
});

test("resolveHazardCardAction resolves direct damage and resist tests with environmental:true waking up Protective (X)", async () => {
  await withChatStub(async (messages) => {
    const actor = makeActor({
      system: {
        wounds: { value: 16, max: 16, critical: 0 },
        characteristics: { t: { total: 40, bonus: 4 }, ag: { total: 40, bonus: 4 } },
        absorption: {
          toughnessBonus: 4,
          body: 8,
          armorOnly: { body: 4 },
          envProtective: 3
        }
      }
    });

    // 1) Direct damage button: 14 raw - (AP 4 - Pen 2 + TB 4 + Protective 3 = 9) => 5 net damage!
    const dmgRes = await resolveHazardCardAction(
      {
        hazardAction: "damage",
        environmental: "1",
        hazardKind: "fire",
        hazardLabel: "Прометий",
        damage: "1d10+4",
        penetration: "2",
        damageType: "energy",
        subtype: "Fl"
      },
      { targetActor: actor, forcedDamageRoll: 14 }
    );
    assert.equal(dmgRes.ok, true);
    assert.equal(dmgRes.environmental, true);
    assert.equal(dmgRes.damageResult.netDamage, 5, "Protective (3) must reduce environmental hazard damage by +3 AP");
    assert.equal(actor.system.wounds.value, 11);
    assert.ok(messages.some(m => String(m.content || "").includes("Protective (3)")));

    // 2) Resist button PASS: roll 20 vs Ag 40 - 10 = 30 -> resisted, no damage or burning
    const passRes = await resolveHazardCardAction(
      {
        hazardAction: "resist",
        environmental: "1",
        hazardKind: "fire",
        hazardLabel: "Прометий",
        testChar: "ag",
        testMod: "-10",
        damage: "1d10+4",
        penetration: "0",
        damageType: "energy",
        condition: "burning"
      },
      { targetActor: actor, forcedRoll: 20 }
    );
    assert.equal(passRes.ok, true);
    assert.equal(passRes.resisted, true);
    assert.equal(passRes.damageApplied, false);
    assert.equal(actor.system.conditions.burning, false);
    assert.equal(actor.system.wounds.value, 11);

    // 3) Resist button FAIL: roll 85 vs Ag 30 -> applies burning + environmental damage (15 raw - (4+4+3=11) = 4 net)
    const failRes = await resolveHazardCardAction(
      {
        hazardAction: "resist",
        environmental: "1",
        hazardKind: "fire",
        hazardLabel: "Прометий",
        testChar: "ag",
        testMod: "-10",
        damage: "1d10+4",
        penetration: "0",
        damageType: "energy",
        condition: "burning"
      },
      { targetActor: actor, forcedRoll: 85, forcedDamageRoll: 15 }
    );
    assert.equal(failRes.ok, true);
    assert.equal(failRes.resisted, false);
    assert.equal(failRes.damageApplied, true);
    assert.equal(failRes.damageResult.netDamage, 4);
    assert.equal(failRes.conditionApplied, "burning");
    assert.equal(actor.system.conditions.burning, true);
    assert.equal(actor.system.wounds.value, 7);

    // 4) Resist button FAIL without damage formula on radiation -> applies +1 Fatigue and radiation condition
    const radActor = makeActor({ system: { fatigue: { value: 0, max: 8 }, characteristics: { t: { total: 40, bonus: 4 } } } });
    const radFail = await resolveHazardCardAction(
      {
        hazardAction: "resist",
        environmental: "1",
        hazardKind: "radiation",
        hazardLabel: "Радиация",
        testChar: "t",
        testMod: "-20",
        damage: "",
        condition: "radiation"
      },
      { targetActor: radActor, forcedRoll: 75 }
    );
    assert.equal(radFail.resisted, false);
    assert.equal(radFail.fatigueGain, 1);
    assert.equal(radFail.conditionApplied, "radiation");
    assert.equal(radActor.system.fatigue.value, 1);
    assert.equal(radActor.system.conditions.radiation, true);
  });
});
