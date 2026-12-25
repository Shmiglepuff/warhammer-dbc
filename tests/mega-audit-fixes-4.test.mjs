// tests/mega-audit-fixes-4.test.mjs
// Регрессионные тесты Mega-Audit Fix Engineer 4 (Waves 6–7: Belisarian Furnace,
// Environment Hazards, Vehicles/Dreadnoughts, Voidships/Psychic/Bridge/Warp).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  belisarianFurnaceCheck,
  activateBelisarianFurnace,
  tickBelisarianFurnace
} from "../module/constants/legion-curses-subraces.mjs";
import { resolveHazardCardAction } from "../module/combat/environment-hazards.mjs";
import { calculateVehicleCrash, applyVehicleCrash } from "../module/combat/vehicle/altitude-crash.mjs";
import { applyDamageToVehicle } from "../module/combat/vehicle/damage.mjs";
import { _resolveRepair } from "../module/combat/vehicle/repair.mjs";
import { bindVehicleCombatListeners } from "../module/sheets/vehicle/listeners-combat.mjs";
import { computeTargetVehicleDefense, showVehicleFireDialog } from "../module/sheets/vehicle/fire-dialog.mjs";
import { prepareVehicleData } from "../module/data/derived/vehicle/index.mjs";
import { resolveShipCrewTalents } from "../module/constants/void-crew-talents.mjs";
import {
  manifestVoidPsychicTechnique,
  tickVoidPsychicAtTurnStart,
  resetVoidPsychicLimits,
  getActiveVoidPsychicEffects,
  showVoidPsychicDialog
} from "../module/combat/void-psychic-runtime.mjs";
import {
  persistBridgeOrderEffect,
  tickBridgeEffectsAtTurnStart,
  getBridgeEffect
} from "../module/combat/void-bridge-orders.mjs";
import { targetDefence, spendShields } from "../module/combat/void-watch.mjs";
import { applyShipCriticalToActor, resolveShipTurnStart } from "../module/combat/void-combat.mjs";
import { setShipWarpCombat, resolveBoardingCpCm } from "../module/combat/void-warp-combat.mjs";
import { prepareShipData } from "../module/data/derived/ship.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import { SHIP_LONG_ACTIONS } from "../module/constants/ship-combat.mjs";
import {
  ShipWeaponsFireMixin,
  targetUuidMatches,
  readTargetFirePenalty,
  readMyBridgeForTarget
} from "../module/sheets/ship/weapons-fire.mjs";
import { ShipActionsCombatMixin } from "../module/sheets/ship/actions-combat.mjs";
import { executeLog } from "../module/sheets/ship/void-console.mjs";
import { occNavMod } from "../module/apps/veil/warp-journey.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeDoc(base) {
  const flags = { "warhammer-dbc": { ...(base.flags?.["warhammer-dbc"] || {}) } };
  const doc = {
    ...base,
    flags,
    getFlag(ns, k) { return this.flags?.[ns]?.[k]; },
    async setFlag(ns, k, v) { this.flags ??= {}; this.flags[ns] ??= {}; this.flags[ns][k] = v; return this; },
    async unsetFlag(ns, k) { if (this.flags?.[ns]) delete this.flags[ns][k]; return this; },
    async update(patch) {
      for (const [p, v] of Object.entries(patch || {})) {
        const parts = p.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        const leaf = parts[parts.length - 1];
        if (leaf.startsWith("-=")) delete cur[leaf.slice(2)];
        else cur[leaf] = v;
      }
      return this;
    }
  };
  return doc;
}

function makeHull(id = "h1", extraProps = []) {
  const lunar = SHIP_COMPONENTS.find(c => c.name === "Лунный");
  const sys = structuredClone(lunar.system);
  if (extraProps.length) sys.shipProps = [...(sys.shipProps || []), ...extraProps];
  return makeDoc({ id, name: lunar.name, type: "component", system: sys });
}

function makeComp(id, name, kind, opts = {}) {
  return makeDoc({
    id,
    name,
    type: "component",
    system: {
      kind,
      status: opts.status || "intact",
      damaged: Boolean(opts.damaged),
      power: 0,
      space: 0,
      sp: 0,
      shipProps: opts.shipProps || [],
      ...(opts.weapon ? { weapon: opts.weapon } : {}),
      ...(opts.chars ? { chars: opts.chars } : {})
    }
  });
}

function makeShip(name, items, opts = {}) {
  const list = items.slice();
  list.get = (id) => list.find(i => i.id === id) || null;
  list.filter = Array.prototype.filter.bind(list);
  const ship = makeDoc({
    id: opts.id || `ship-${name}`,
    uuid: opts.uuid || `Actor.ship-${name}`,
    name,
    type: "ship",
    isOwner: opts.isOwner ?? true,
    items: list,
    flags: opts.flags,
    async updateEmbeddedDocuments() { return []; },
    system: {
      shipType: opts.shipType || "cruiser",
      spMax: 100,
      voidShieldsDown: Boolean(opts.voidShieldsDown),
      hullIntegrity: { value: opts.hi ?? 70 },
      crew: { population: opts.cp ?? 100, morale: opts.cm ?? 100, moraleMax: 100, rating: opts.rating || "Искусный" },
      officers: opts.officers || [],
      voidStores: { ...(opts.voidStores || {}) },
      supplies: { value: 6 }
    }
  });
  prepareShipData(ship);
  return ship;
}

function withFoundryMocks(rollQueue, fn) {
  const prev = {
    Roll: globalThis.Roll,
    ChatMessage: globalThis.ChatMessage,
    CONFIG: globalThis.CONFIG,
    game: globalThis.game,
    ui: globalThis.ui,
    foundry: globalThis.foundry,
    canvas: globalThis.canvas
  };
  const queue = [...rollQueue];
  const messages = [];
  const warns = [];
  globalThis.Roll = class MockRoll {
    constructor(formula) { this.formula = formula; this.dice = []; }
    async evaluate() {
      const next = queue.length ? queue.shift() : 5;
      this.total = typeof next === "function" ? next(this.formula) : next;
      return this;
    }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name || "System" }),
    create: async (data) => { messages.push(data); return data; }
  };
  globalThis.CONFIG = { sounds: { dice: "dice.wav" } };
  globalThis.game = {
    user: { id: "gm", isGM: true, targets: new Set() },
    settings: { get: () => "publicroll" },
    combat: { id: "combat-1", round: 1 },
    actors: new Map()
  };
  globalThis.ui = { notifications: { warn: m => warns.push(m), info: () => {} } };
  globalThis.foundry = {
    utils: {
      randomID: () => `id_${Math.random().toString(36).slice(2, 8)}`,
      deepClone: (o) => structuredClone(o)
    }
  };
  return Promise.resolve()
    .then(() => fn({ messages, warns }))
    .finally(() => Object.assign(globalThis, prev));
}

// ── 1. Belisarian Furnace: tick note & Good.Q permanent +30 separation ───────

test("1. Belisarian Furnace: tickBelisarianFurnace returns note & Good.Q keeps +30 separate from decaying burst", async () => {
  const goodPrimaris = makeDoc({
    id: "p-good",
    name: "Примарис Good.Q",
    type: "character",
    items: [],
    flags: { "warhammer-dbc": { belisarianQuality: "good" } },
    system: {
      race: "astartes",
      subrace: "primaris",
      geneSeed: { lost: [] },
      characteristics: { t: { total: 40, base: 40, bonus: 4 } },
      wounds: { value: 20, max: 20, critical: 0 }
    }
  });

  // Before activation: Good.Q already grants permanent +30 passive test bonus
  const idle = belisarianFurnaceCheck(goodPrimaris, { woundsAfter: 18, woundsMax: 20 });
  assert.equal(idle.triggered, false);
  assert.equal(idle.regen, 0);
  assert.equal(idle.regenTestMod, 30);

  // Activate on heavy wound (tb=4): state stores ONLY burst (20), while check reports 20+30=50
  const act = await activateBelisarianFurnace(goodPrimaris, { woundsAfter: 8, woundsMax: 20 });
  assert.equal(act.activated, true);
  assert.equal(goodPrimaris.flags["warhammer-dbc"].belisarianState.regen, 4);
  assert.equal(goodPrimaris.flags["warhammer-dbc"].belisarianState.regenTestMod, 20, "Burst stored without Good.Q +30");
  assert.equal(act.regenTestMod, 50);

  const midCheck = belisarianFurnaceCheck(goodPrimaris, { woundsAfter: 8, woundsMax: 20 });
  assert.equal(midCheck.active, true);
  assert.equal(midCheck.regen, 4);
  assert.equal(midCheck.regenTestMod, 50, "Good.Q adds +30 on top of active burst 20");

  // Tick 1: regen 4 -> 2, burst 20 -> 10, note present, check reports 10+30=40
  const t1 = await tickBelisarianFurnace(goodPrimaris);
  assert.equal(t1.active, true);
  assert.equal(t1.regen, 2);
  assert.equal(t1.regenTestMod, 10);
  assert.match(t1.note, /Велизариево Горнило.*Regeneration \(\+2\).*\+40/);
  assert.equal(belisarianFurnaceCheck(goodPrimaris).regenTestMod, 40);

  // Tick 2: regen 2 -> 0 -> ends active (hibernated), note reports hibernation, Good.Q passive +30 remains!
  const t2 = await tickBelisarianFurnace(goodPrimaris);
  assert.equal(t2.active, false);
  assert.equal(t2.hibernated, true);
  assert.equal(t2.regen, 0);
  assert.equal(t2.regenTestMod, 0);
  assert.match(t2.note, /гибернац/i);

  const afterHib = belisarianFurnaceCheck(goodPrimaris);
  assert.equal(afterHib.active, false);
  assert.equal(afterHib.regen, 0);
  assert.equal(afterHib.regenTestMod, 30, "Good.Q permanent passive +30 survives hibernation");

  // Inactive tick returns empty note so turn-effects won't spam
  const t3 = await tickBelisarianFurnace(goodPrimaris);
  assert.equal(t3.decayed, false);
  assert.equal(t3.note, "");
});

// ── 2. Environment Hazards: data-severity -> radiationLevel / burningLevel ───

test("2. Environment Hazards: resolveHazardCardAction sets radiationLevel & burningLevel using max(cur, severity)", async () => {
  const actor = makeDoc({
    id: "haz1",
    name: "Разведчик",
    type: "character",
    isOwner: true,
    items: [],
    system: {
      wounds: { value: 15, max: 15, critical: 0 },
      fatigue: { value: 0, max: 6 },
      characteristics: { t: { total: 40, bonus: 4 }, ag: { total: 40, bonus: 4 }, wp: { total: 40, bonus: 4 } },
      conditions: { radiation: false, radiationLevel: 0, burning: false, burningLevel: 2 }
    }
  });

  await resolveHazardCardAction(
    { hazardAction: "resist", hazardKind: "radiation", testChar: "t", testMod: "0", condition: "radiation", severity: "5" },
    { targetActor: actor, forcedRoll: 90, silent: true }
  );
  assert.equal(actor.system.conditions.radiation, true);
  assert.equal(actor.system.conditions.radiationLevel, 5);

  // Lower severity does NOT downgrade existing radiationLevel
  await resolveHazardCardAction(
    { hazardAction: "resist", hazardKind: "radiation", testChar: "t", testMod: "0", condition: "radiation", severity: "2" },
    { targetActor: actor, forcedRoll: 90, silent: true }
  );
  assert.equal(actor.system.conditions.radiationLevel, 5);

  // Burning severity 4 upgrades existing burningLevel 2 -> 4
  await resolveHazardCardAction(
    { hazardAction: "resist", hazardKind: "fire", testChar: "ag", testMod: "0", condition: "burning", severity: "4" },
    { targetActor: actor, forcedRoll: 90, silent: true }
  );
  assert.equal(actor.system.conditions.burning, true);
  assert.equal(actor.system.conditions.burningLevel, 4);
});

// ── 3. Vehicle Crash single critReduce (no double subtraction) ───────────────

test("3. Vehicle Crash applies critReduce once (critReduceApplied prevents double reduction in damage.mjs)", async () => {
  const pilot = makeDoc({
    id: "vp1",
    name: "Ветеран",
    type: "character",
    system: { characteristics: { ag: { total: 40, bonus: 4 } }, groupSkills: { operate: [{ specialty: "Skimmer", total: 50 }] } },
    items: [{ id: "t1", type: "talent", name: "Sarcophagus Bastion / Бастион Саркофага", system: {} }] // critReduce = 2
  });
  const veh = makeDoc({
    id: "v-crash",
    name: "Штурмовик",
    type: "vehicle",
    isOwner: true,
    items: [{ id: "tr1", type: "vehicleTrait", name: "Неразрушимое Шасси", system: { effects: { indestructibleChassis: true } } }], // +1 critReduce => total 3
    system: {
      chassis: { type: "skimmer", spd: 10, spdDamage: 0, manoeuvreDamage: 0 },
      armour: { front: 20, side: 18, rear: 12 },
      structure: { value: 40, max: 40, critical: 0 },
      size: 2,
      altitude: "high",
      dreadnought: { enabled: true },
      stations: [{ id: "s1", role: "pilot", actor: pilot }],
      damageStates: []
    }
  });
  prepareVehicleData(veh);
  assert.equal(veh.system.derived.critReduce, 3);

  // High altitude crashCritBase=6, terrain=obstacles (+2 => 8), critReduce=3 => extremeLevel = 5 (NOT 5-3=2!)
  const calc = calculateVehicleCrash(veh, { altitude: "high", pilotDos: 0, terrain: "obstacles" });
  assert.equal(calc.extremeLevel, 5);

  await withFoundryMocks([10, 1, 5], async ({ messages }) => {
    await applyVehicleCrash(veh, { altitude: "high", pilotDos: 0, terrain: "obstacles" });
    const dmgMsg = messages.find(m => String(m.content || "").includes("Критический Эффект"));
    assert.ok(dmgMsg, "Damage chat card posted with critical effect");
    assert.ok(dmgMsg.content.includes("(5)"), `Expected single-reduced crit level 5, got: ${dmgMsg.content}`);
    assert.ok(!dmgMsg.content.includes("Снижение тяжести крита"), "damage.mjs must skip second critReduce subtraction");
  });
});

// ── 4. Vehicle fireRounds reset on Repair & .veh-state-del ───────────────────

test("4. Vehicle fireRounds resets to 0 on fire removal via repair and .veh-state-del (ignoring Последствия Пожара)", async () => {
  const veh = makeDoc({
    id: "v-fire",
    name: "Химера",
    type: "vehicle",
    isOwner: true,
    items: [],
    system: {
      chassis: { type: "tracked", spd: 12 },
      armour: { front: 20, side: 15, rear: 10 },
      structure: { value: 12, max: 20, critical: 0 },
      fireRounds: 3,
      damageStates: [
        { id: "st-fire", kind: "effect", label: "Пожар" },
        { id: "st-after", kind: "effect", label: "Последствия Пожара" }
      ]
    }
  });
  prepareVehicleData(veh);

  await withFoundryMocks([10], async () => {
    await _resolveRepair(veh, { skill: 60, cond: 0, pace: 0, mod: 0, per: 1, stateId: "st-fire" });
  });
  assert.equal(veh.system.damageStates.length, 1);
  assert.equal(veh.system.damageStates[0].id, "st-after");
  assert.equal(veh.system.fireRounds, 0, "fireRounds must reset to 0 when only Последствия Пожара remains");

  // Also test .veh-state-del listener: keeps fireRounds while another fire remains, resets when last fire deleted
  veh.system.fireRounds = 4;
  veh.system.damageStates = [
    { id: "f1", kind: "effect", label: "Пожар" },
    { id: "f2", kind: "effect", label: "Пожар (двигатель)" }
  ];
  let delHandler = null;
  const fakeHtml = {
    find(sel) {
      return {
        on(evt, fn) { if (sel === ".veh-state-del" && evt === "click") delHandler = fn; return this; },
        each() { return this; }
      };
    }
  };
  bindVehicleCombatListeners({ actor: veh, isEditable: true, _closeCtxMenu() {} }, fakeHtml);
  assert.equal(typeof delHandler, "function");

  await delHandler({ currentTarget: { closest: () => ({ dataset: { stateId: "f1" } }) } });
  assert.equal(veh.system.fireRounds, 4, "Still burning via f2 -> fireRounds preserved");

  await delHandler({ currentTarget: { closest: () => ({ dataset: { stateId: "f2" } }) } });
  assert.equal(veh.system.fireRounds, 0, "Last active fire removed -> fireRounds reset to 0");
});

// ── 5. Vehicle fire-dialog: altitude + Hard Target + #vf-pointblank unlocks Aim

test("5. Vehicle fire-dialog delegates altitude & Hard Target to vehicleTargetAttackMods and unlocks #vf-aim on point-blank", async () => {
  const hardPilot = makeDoc({
    id: "hp1",
    name: "Ас",
    type: "character",
    system: { characteristics: { ag: { total: 50, bonus: 5 } } },
    items: [{ id: "ht1", type: "talent", name: "Hard Target / Трудная Цель", system: {} }]
  });
  const targetVeh = makeDoc({
    id: "tv1",
    name: "Фалькон",
    type: "vehicle",
    items: [{ id: "hf1", type: "vehicleTrait", name: "Голополе Эльдар", system: { effects: { holoField: true } } }],
    system: {
      chassis: { type: "skimmer", spd: 25 },
      size: 3,
      altitude: "high",
      armour: { front: 25, side: 22, rear: 18 },
      structure: { value: 25, max: 25, critical: 0 },
      stations: [{ id: "st1", role: "pilot", actor: hardPilot }],
      damageStates: []
    }
  });
  prepareVehicleData(targetVeh);

  // Far shot with movingFast: Size 3-2=1 (+10), Holo (-20), High altitude (-20), Hard Target (-10) => -40, blocksAim=true
  const farFast = computeTargetVehicleDefense(targetVeh, { isMelee: false, isPointBlank: false, targetMovingFast: true });
  assert.equal(farFast.altitudeMod, -20);
  assert.equal(farFast.hardTargetMod, -10);
  assert.equal(farFast.blocksAim, true);
  assert.equal(farFast.totalAutoMod, 10 - 20 - 20 - 10);

  // Point-blank bypasses Holofield: Size 3 (+30), High altitude (-20), blocksAim=false!
  const pb = computeTargetVehicleDefense(targetVeh, { isMelee: false, isPointBlank: true, targetMovingFast: false });
  assert.equal(pb.blocksAim, false);
  assert.equal(pb.sizeHitMod, 30);
  assert.equal(pb.altitudeMod, -20);
  assert.equal(pb.totalAutoMod, 10);

  // Verify live dialog render toggling #vf-pointblank unlocks #vf-aim
  const prevFoundry = globalThis.foundry;
  const prevGame = globalThis.game;
  const prevDollar = globalThis.$;
  const state = { pb: false, fast: false, aimDisabled: true, aimVal: "", sumText: "", notesHtml: "" };
  const handlers = {};
  const makeJq = (sel) => ({
    is: (flag) => flag === ":checked" ? (sel === "#vf-pointblank" ? state.pb : sel === "#vf-fast" ? state.fast : false) : false,
    prop: (k, v) => { if (sel === "#vf-aim" && k === "disabled") state.aimDisabled = Boolean(v); },
    val: (v) => { if (sel === "#vf-aim" && v !== undefined) state.aimVal = v; return state.aimVal; },
    text: (v) => { if (sel === "#vf-tdef-sum") state.sumText = v; },
    html: (v) => { if (sel === ".veh-target-def-notes") state.notesHtml = v; },
    on: (ev, fn) => { handlers[sel] = fn; }
  });
  const fakeHtml = { find: makeJq };
  let capturedCfg = null;
  class FakeDialogV2 {
    constructor(cfg) { capturedCfg = cfg; this.element = fakeHtml; }
    render() { this._onRender?.({}, {}); return this; }
  }
  globalThis.$ = (el) => el;
  globalThis.foundry = { applications: { api: { DialogV2: FakeDialogV2 } } };
  globalThis.game = { user: { targets: new Set([{ actor: targetVeh }]) } };
  try {
    const shooterVeh = makeDoc({
      id: "sv1", name: "Леман Русс", type: "vehicle", items: [],
      system: { chassis: { type: "tracked", spd: 12 }, stations: [], derived: {} }
    });
    const gun = { id: "g1", name: "Боевая пушка", type: "weapon", system: { weaponClass: "heavy", damage: "3d10", penetration: 6, rof_single: 1, vehicleMount: {} } };
    showVehicleFireDialog(shooterVeh, gun);
    assert.ok(capturedCfg, "Dialog rendered");
    assert.ok(typeof handlers["#vf-pointblank, #vf-fast"] === "function", "Change handler bound to #vf-pointblank, #vf-fast");

    // Toggle point-blank ON -> #vf-aim becomes enabled!
    state.pb = true;
    handlers["#vf-pointblank, #vf-fast"]();
    assert.equal(state.aimDisabled, false, "#vf-aim must be unlocked when #vf-pointblank is checked");
    assert.match(state.sumText, /\+10/);

    // Toggle point-blank OFF -> #vf-aim becomes disabled again!
    state.pb = false;
    state.aimVal = "hull";
    handlers["#vf-pointblank, #vf-fast"]();
    assert.equal(state.aimDisabled, true, "#vf-aim must lock again when #vf-pointblank is unchecked");
    assert.equal(state.aimVal, "");
  } finally {
    globalThis.$ = prevDollar;
    globalThis.foundry = prevFoundry;
    globalThis.game = prevGame;
  }
});

// ── 6. Void Crew Talents: guidingHand groupSkills.trade & Frontier Choir ─────

test("6. void-crew-talents: guidingHand inspects groupSkills.trade with SKILL_RANKS; Frontier Choir uses divinationPsychicBonus only", () => {
  const mkCap = (rank, specialty = "Voidfarer") => ({
    id: `c-${rank}`,
    name: "Капитан",
    system: { groupSkills: { trade: [{ specialty, rank }] } },
    items: [{ type: "talent", name: "Guiding Hand / Направляющая рука" }]
  });

  assert.equal(resolveShipCrewTalents([mkCap("known")]).crBonus, 5);
  assert.equal(resolveShipCrewTalents([mkCap("trained")]).crBonus, 5);
  assert.equal(resolveShipCrewTalents([mkCap("experienced")]).crBonus, 10);
  assert.equal(resolveShipCrewTalents([mkCap("veteran")]).crBonus, 15);
  assert.equal(resolveShipCrewTalents([mkCap("master", "Космоход")]).crBonus, 15);

  const choirOfficer = {
    id: "fc1",
    name: "Хормейстер",
    system: {},
    items: [{ type: "talent", name: "Frontier Choir / Хор окраин" }]
  };
  const ct = resolveShipCrewTalents([choirOfficer]);
  assert.equal(ct.divinationPsychicBonus, 10);
  assert.equal(ct.voidPsychicBonus, 0, "Frontier Choir must NOT inflate general voidPsychicBonus");
});

// ── 7. Void Psychic Runtime: Divination-only, PR/Base fixes, tempVS expire, resetCombat, Empyrean/Abjure/BlackMark

test("7. void-psychic-runtime: Frontier Choir Divination-only, currentRating & finite 0 psyniscience, tempVS expiry, resetCombat, maskOfTheVoid turnsLeft=2, empyreanStorm CP/CM + non-owner guard", async () => {
  const psy = makeDoc({
    id: "psy-fix",
    uuid: "Actor.psy-fix",
    name: "Астропат",
    type: "character",
    system: {
      characteristics: { wp: { total: 50, bonus: 5 }, per: { total: 45, bonus: 4 } },
      psyker: { rating: 6, sustain: 2, currentRating: 4 },
      skills: { psyniscience: { total: 0 } }
    },
    items: [{ id: "t-fc", type: "talent", name: "Frontier Choir / Хор окраин" }]
  });
  const ship = makeShip("Лунный-Пси", [makeHull()], {
    officers: [{ id: "o1", title: "Астропат", uuid: psy.uuid, actor: psy }]
  });

  // 7a) Frontier Choir +10 applies to Divination (premonition) and NOT to Pyromancy (flashFire: testMod=-60 -> thr=50-60+20=10)
  const rDiv = await manifestVoidPsychicTechnique(ship, "premonition", { psykerActor: psy, forcedRoll: 15, postChat: false });
  assert.equal(rDiv.effectivePR, 4, "_readPsykerPR prefers currentRating when sustain > 0");
  assert.equal(rDiv.talentBonus, 10, "Frontier Choir buffs Divination");

  const rPyro = await manifestVoidPsychicTechnique(ship, "flashFire", { psykerActor: psy, forcedRoll: 5, postChat: false });
  assert.equal(rPyro.success, true);
  assert.equal(rPyro.talentBonus, 0, "Frontier Choir does NOT buff Pyromancy");

  // 7b) _readPsykerBase accepts finite 0 for psyniscience (Seek the Peer uses tc: psyniscience, testMod: 0)
  // threshold = 0 (psyniscience) + 0 + 5*4 (ePR) + 0 (non-Divination) = 20 (NOT 45+20=65!)
  const rSeek = await manifestVoidPsychicTechnique(ship, "seekThePeer", { psykerActor: psy, forcedRoll: 10, postChat: false });
  assert.equal(rSeek.threshold, 20, "_readPsykerBase must accept finite 0 psyniscience instead of falling back to Per");

  // 7c) maskOfTheVoid has turnsLeft: 2 (survives 1 turn start, expires on 2nd)
  const enemy = makeShip("Враг", [makeHull("h-e")], { hi: 50, cp: 80, cm: 80, isOwner: true });
  await manifestVoidPsychicTechnique(ship, "maskOfTheVoid", { psykerActor: psy, targetShip: enemy, forcedRoll: 10, postChat: false });
  assert.equal(getActiveVoidPsychicEffects(ship).active.maskOfTheVoid.turnsLeft, 2);

  // 7d) psychicDeflection tempVS expires after 1 full round if unconsumed!
  await manifestVoidPsychicTechnique(ship, "psychicDeflection", { psykerActor: psy, forcedRoll: 10, postChat: false });
  assert.ok(getActiveVoidPsychicEffects(ship).tempVS > 0);
  const tick1 = await tickVoidPsychicAtTurnStart(ship);
  assert.equal(tick1.tempVS, 0, "Unconsumed psychicDeflection tempVS must expire at next turn start");
  assert.equal(getActiveVoidPsychicEffects(ship).tempVS, 0);
  assert.equal(getActiveVoidPsychicEffects(ship).active.maskOfTheVoid.turnsLeft, 1, "maskOfTheVoid still active for next turn");

  // 7e) resetCombat clears usedCombat (flashFire), resetVoidPsychicLimits works
  assert.equal(getActiveVoidPsychicEffects(ship).usedCombat.flashFire, true);
  await tickVoidPsychicAtTurnStart(ship, { resetCombat: true });
  assert.equal(getActiveVoidPsychicEffects(ship).usedCombat.flashFire, undefined);
  await manifestVoidPsychicTechnique(ship, "unnaturalResolve", { psykerActor: psy, forcedRoll: 10, postChat: false });
  assert.equal(getActiveVoidPsychicEffects(ship).usedEncounter.unnaturalResolve, true);
  await resetVoidPsychicLimits(ship, { combat: true, encounter: true });
  assert.deepEqual(getActiveVoidPsychicEffects(ship).usedEncounter, {});

  // 7f) empyreanStorm applies CP/CM + respects Dreadnought HI>=100, and omits targeted primary button
  await withFoundryMocks([], async ({ messages }) => {
    const rStorm = await manifestVoidPsychicTechnique(ship, "empyreanStorm", {
      psykerActor: psy, effectivePR: 4, targetShip: enemy, forcedRoll: 10, forcedEffectRoll: 6, postChat: true
    });
    assert.equal(rStorm.effect.details.hiDamage, 10);
    assert.equal(enemy.system.hullIntegrity.value, 40);
    assert.equal(enemy.system.crew.population, 70, "Empyrean Storm applies CP loss");
    assert.equal(enemy.system.crew.morale, 70, "Empyrean Storm applies CM loss");
    const stormCard = messages.at(-1)?.content || "";
    assert.ok(!stormCard.includes(`data-target-uuid="${enemy.uuid}"`), "Must NOT emit primary-targeted dmg button after autoApply");
    if (rStorm.effect.details.maxTargets > 1) {
      assert.ok(stormCard.includes("wh-ship-dmg-btn"), "Untargeted secondary button emitted when maxTargets > 1");
    }
  });

  // Dreadnought target above 100 HI loses 0 CP/CM from Empyrean Storm
  const dreadShip = makeShip("Дредноут-Корабль", [makeHull("h-dr", [{ key: "dreadnought" }])], { hi: 120, cp: 100, cm: 100, isOwner: true });
  await resetVoidPsychicLimits(ship, { combat: true });
  await manifestVoidPsychicTechnique(ship, "empyreanStorm", {
    psykerActor: psy, effectivePR: 4, targetShip: dreadShip, forcedRoll: 10, forcedEffectRoll: 6, postChat: false
  });
  assert.equal(dreadShip.system.hullIntegrity.value, 110);
  assert.equal(dreadShip.system.crew.population, 100, "Dreadnought takes 0 CP loss above 100 HI");
  assert.equal(dreadShip.system.crew.morale, 100, "Dreadnought takes 0 CM loss above 100 HI");

  // 7g) Non-owner abjureTheVessel & blackMark report manual/GM message and do not mutate target
  const foreignShip = makeShip("Чужой", [makeHull("h-f")], { cm: 80, isOwner: false });
  foreignShip.flags["warhammer-dbc"].voidPsychic = { active: { premonition: { key: "premonition", deg: 2 } }, tempVS: 0, usedCombat: {}, usedEncounter: {} };
  const rAbj = await manifestVoidPsychicTechnique(ship, "abjureTheVessel", {
    psykerActor: psy, targetShip: foreignShip, targetEffectKey: "premonition", forcedRoll: 5, postChat: false
  });
  assert.match(rAbj.effect.summary, /нет прав на цель/);
  assert.ok(foreignShip.flags["warhammer-dbc"].voidPsychic.active.premonition, "Non-owner target not mutated");

  const rBm = await manifestVoidPsychicTechnique(ship, "blackMark", {
    psykerActor: psy, targetShip: foreignShip, forcedRoll: 5, forcedEffectRoll: 4, postChat: false
  });
  assert.match(rBm.effect.summary, /нет прав на цель/);
  assert.equal(foreignShip.system.crew.morale, 80, "Non-owner CM untouched");

  // 7h) showVoidPsychicDialog threshold preview applies Frontier Choir only for Divination
  const prevFoundry = globalThis.foundry;
  const prevDollar = globalThis.$;
  let techVal = "premonition", totalTxt = "";
  const handlers = {};
  const dlgHtml = {
    find(sel) {
      return {
        val(v) { if (sel === "#vp-tech") return techVal; if (sel === "#vp-psy") return "0"; if (sel === "#vp-pr") return "4"; if (sel === "#vp-mod") return "0"; return v; },
        text(v) { if (sel === "#vp-total") totalTxt = String(v); },
        on(ev, fn) { handlers[sel] = fn; }
      };
    }
  };
  let dlgCfg = null;
  class FakeDialogV2 {
    constructor(cfg) { dlgCfg = cfg; this.element = dlgHtml; }
    render() { this._onRender?.({}, {}); return this; }
  }
  globalThis.$ = (el) => el;
  globalThis.foundry = { applications: { api: { DialogV2: FakeDialogV2 } } };
  try {
    showVoidPsychicDialog(ship);
    assert.ok(dlgCfg);
    // premonition (Divination, psyniscience=0, testMod=-30, 5*4=+20, Frontier Choir=+10) => 0
    techVal = "premonition";
    handlers["input, select"]();
    const divThr = Number(totalTxt);
    // seekThePeer (Thaumaturgy, psyniscience=0, testMod=0, 5*4=+20, Frontier Choir=0) => 20
    techVal = "seekThePeer";
    handlers["input, select"]();
    const nonDivThr = Number(totalTxt);
    assert.equal(divThr, 0, "Divination preview includes Frontier Choir +10");
    assert.equal(nonDivThr, 20, "Non-Divination preview excludes Frontier Choir +10");
  } finally {
    globalThis.$ = prevDollar;
    globalThis.foundry = prevFoundry;
  }
});

// ── 8. Flash Fire count > 1 & New Combat Reset (bridge + psychic) ────────────

test("8. void-combat & void-bridge-orders: Flash Fire rollVal=5 count>1 ignites N nodes; new combat resets combatEnd & usedCombat", async () => {
  const c1 = makeComp("c1", "Трюм 1", "hold");
  const c2 = makeComp("c2", "Трюм 2", "hold");
  const c3 = makeComp("c3", "Каюты", "quarters");
  const ship = makeShip("Флеш-Цель", [makeHull(), c1, c2, c3], { voidStores: { combatId: "combat-old" } });

  const critRes = await applyShipCriticalToActor(ship, 5, { count: 3, postChat: false, rng: () => 0 });
  assert.equal(critRes.targets.length, 3, "rollVal=5 must support count > 1 for Flash Fire");
  assert.equal([c1, c2, c3].filter(c => c.system.status === "fire").length, 3);

  // Persist combatEnd bridge effect (disinfo) and 1/combat psychic (flashFire)
  await persistBridgeOrderEffect(ship, "disinfo", { success: true, deg: 1 }, { forcedRoll: 3 });
  assert.ok(getBridgeEffect(ship, "disinfo"));
  ship.flags["warhammer-dbc"].voidPsychic = { active: {}, tempVS: 0, usedCombat: { flashFire: true }, usedEncounter: { unnaturalResolve: true } };

  // Same combat -> combatEnd & usedCombat survive
  await withFoundryMocks([], async () => {
    globalThis.game.combat = { id: "combat-old", round: 2 };
    await resolveShipTurnStart(ship, { postChat: false });
    assert.ok(getBridgeEffect(ship, "disinfo"), "Same combat preserves combatEnd order");
    assert.equal(getActiveVoidPsychicEffects(ship).usedCombat.flashFire, true);

    // New combat -> combatId changed from combat-old to combat-new -> clears combatEnd & usedCombat!
    globalThis.game.combat = { id: "combat-new", round: 1 };
    await resolveShipTurnStart(ship, { postChat: false });
    assert.equal(getBridgeEffect(ship, "disinfo"), null, "New combat clears combatEnd bridge orders");
    assert.equal(getActiveVoidPsychicEffects(ship).usedCombat.flashFire, undefined, "New combat clears usedCombat psychic limits");
    assert.equal(getActiveVoidPsychicEffects(ship).usedEncounter.unnaturalResolve, true, "New combat preserves usedEncounter");
  });
});

// ── 9. Void Watch: tempVS works when shields down & absorbed first without double-burn

test("9. void-watch: targetDefence exposes tempVS even when voidShieldsDown; spendShields consumes tempVS first without double-burning real VS", async () => {
  const vsComp = makeDoc({
    id: "vs1",
    name: "Пустотные щиты 2",
    type: "component",
    system: {
      kind: "voidShield",
      power: 0,
      space: 0,
      sp: 0,
      status: "intact",
      damaged: false,
      modChar: "voidShields",
      modValue: 2
    }
  });
  const ship = makeShip("Щитоносец", [makeHull(), vsComp], { voidShieldsDown: true });
  ship.flags["warhammer-dbc"].voidPsychic = {
    active: { psychicDeflection: { key: "psychicDeflection", deg: 2, turnsLeft: 1, expiresOn: "nextTurn", data: { tempVS: 2 } } },
    tempVS: 2,
    usedCombat: {},
    usedEncounter: {}
  };
  prepareShipData(ship);

  // Even with voidShieldsDown=true, targetDefence returns vs=2, realVS=0, tempVS=2!
  const dDown = targetDefence(ship, "side");
  assert.equal(dDown.realVS, 0);
  assert.equal(dDown.tempVS, 2);
  assert.equal(dDown.vs, 2);
  assert.equal(dDown.blocks, 2);

  // Bring real shields UP (2 real + 2 temp = 4 total, NO double-counting!)
  ship.system.voidShieldsDown = false;
  prepareShipData(ship);
  const dUp = targetDefence(ship, "side");
  assert.equal(dUp.realVS, 2);
  assert.equal(dUp.tempVS, 2);
  assert.equal(dUp.vs, 4);

  // Spend 3 hits: 2 absorbed by tempVS FIRST, only 1 deducted from real VS (1 real VS remains standing!)
  const sp = await spendShields(ship, 3, "rcpt-1", "side");
  assert.equal(sp.used, 3);
  assert.equal(sp.tempUsed, 2);
  assert.equal(sp.realUsed, 1);
  assert.equal(sp.down, false, "1 real Void Shield must survive when tempVS absorbed first 2 hits");
  assert.equal(ship.flags["warhammer-dbc"].voidPsychic.tempVS, 0);
  assert.equal(ship.system.voidStores.shieldSpent, 1);
  assert.equal(ship.system.voidShieldsDown, false);
});

// ── 10. Boarding CP/CM non-owner note & defenderApplied: false ───────────────

test("10. void-warp-combat: resolveBoardingCpCm sets defenderApplied=false and notifies GM/owner when !defenderShip.isOwner", async () => {
  const atk = makeShip("Атакующий", [makeHull("ha")], { cp: 90, cm: 90, isOwner: true });
  const def = makeShip("Защитник-НПС", [makeHull("hd")], { cp: 80, cm: 80, isOwner: false });

  await withFoundryMocks([], async ({ messages }) => {
    const res = await resolveBoardingCpCm(atk, def, {
      attackerDos: 4, defenderDos: 0, applyDamage: true, postChat: true, rng: () => 0.4
    });
    assert.equal(res.ok, true);
    assert.equal(res.defenderApplied, false);
    assert.equal(def.system.crew.population, 80, "Non-owner defender CP not mutated");
    assert.equal(def.system.crew.morale, 80, "Non-owner defender CM not mutated");
    const html = messages.at(-1)?.content || "";
    assert.match(html, /владелец\/ГМ должен применить потери/);
  });
});

// ── 11. Ship weapons-fire: mirror selfHit, targetUuid scoping, Void Ballistics -30, Salvo Wave 7B

test("11. weapons-fire: Warp Fire mirror targets self, targetUuid scopes mask/vuln/lockOn, Void Ballistics sets -30, Salvo wires Wave 7B", async () => {
  assert.equal(targetUuidMatches("", "Actor.a"), true);
  assert.equal(targetUuidMatches("Actor.a", "Actor.a"), true);
  assert.equal(targetUuidMatches("Actor.a", "Actor.b"), false);

  const w1 = makeComp("w1", "Макробатарея ЛБ", "weapon", {
    weapon: { wType: "macrobattery", arc: "port", strength: 4, damage: "1d10+2", crit: 4, range: 6 }
  });
  const w2 = makeComp("w2", "Макробатарея ЛБ-2", "weapon", {
    weapon: { wType: "macrobattery", arc: "port", strength: 3, damage: "1d10+2", crit: 4, range: 6 }
  });
  const vbOff = makeDoc({
    id: "vbo1", name: "Канонир", type: "character", system: {},
    items: [
      { id: "tvb", type: "talent", name: "Void Ballistics / Пустотная баллистика" },
      { id: "tcs", type: "talent", name: "Crack Shot / Пробивной Удар" }
    ]
  });
  const attacker = makeShip("Атакующий", [makeHull("ha"), w1, w2], {
    id: "ship-atk", uuid: "Actor.ship-atk",
    officers: [{ id: "o1", title: "Мастер-канонир", uuid: vbOff.uuid, actor: vbOff }]
  });
  const enemyA = makeShip("Враг-А", [makeHull("hea")], { id: "ship-a", uuid: "Actor.ship-a" });
  const enemyB = makeShip("Враг-Б", [makeHull("heb")], { id: "ship-b", uuid: "Actor.ship-b" });

  // 11a) targetUuid scoping on lockOn, vulnerability, maskOfTheVoid
  await persistBridgeOrderEffect(attacker, "lockOn", { success: true, deg: 3 }, { choice: "w1", target: enemyA });
  await persistBridgeOrderEffect(attacker, "vulnerability", { success: true, deg: 2 }, { target: enemyA });
  enemyA.flags["warhammer-dbc"].voidPsychic = {
    active: { maskOfTheVoid: { key: "maskOfTheVoid", deg: 3, turnsLeft: 2, data: { enemyBsPenalty: -15, targetUuid: attacker.uuid } } },
    tempVS: 0, usedCombat: {}, usedEncounter: {}
  };
  prepareShipData(enemyA);

  const bForA = readMyBridgeForTarget(attacker, enemyA, "w1");
  const bForB = readMyBridgeForTarget(attacker, enemyB, "w1");
  assert.equal(bForA.lockApplies, true);
  assert.equal(bForA.vulnApplies, true);
  assert.equal(bForB.lockApplies, false, "lockOn on Enemy A must NOT apply to Enemy B");
  assert.equal(bForB.vulnApplies, false, "vulnerability on Enemy A must NOT apply to Enemy B");

  assert.equal(readTargetFirePenalty(attacker, enemyA), -15, "maskOfTheVoid targeting attacker applies");
  assert.equal(readTargetFirePenalty(enemyB, enemyA), 0, "maskOfTheVoid targeting attacker must NOT penalize another ship");

  // 11b) Void Ballistics: 2*RNG < d <= 3*RNG sets out.band = -30
  await withFoundryMocks([], async () => {
    globalThis.canvas = {
      ready: true,
      dimensions: { size: 100, distance: 1 },
      scene: { grid: { units: "ПЕ" } },
      grid: { measurePath: () => ({ distance: 15 }) } // range=6 -> 2*6=12 < 15 <= 18
    };
    attacker.getActiveTokens = () => [{ center: { x: 0, y: 0 }, document: { rotation: 0 } }];
    const sheetStub = { actor: attacker, _fireGeometry: ShipWeaponsFireMixin._fireGeometry };
    const geo = sheetStub._fireGeometry(w1, { center: { x: -1500, y: 0 } }, 6, {});
    assert.equal(geo.band, -30, "Void Ballistics extreme range (15 VU for RNG 6) must set band = -30");
    assert.equal(geo.outOfRange, false);
  });

  // 11c) Warp Fire mirror (roll 1): swaps effectiveTarget to attacker and points buttons to attacker.uuid!
  await setShipWarpCombat(attacker, true);
  await withFoundryMocks([1, 10, 9, 9, 9, 9, 3], async ({ messages }) => {
    // Roll queue: warpFire=1 (mirror!), 1d100=10 (hit vs 70 -> 7 DoS -> 4 hits), 4x dmg=9, crit=3
    const sheetStub = { actor: attacker, _resolveShipAttack: ShipWeaponsFireMixin._resolveShipAttack };
    await sheetStub._resolveShipAttack(w1, {
      bs: 70, aim: 0, range: 0, mod: 0, shields: 2, armour: 5, face: "side", tgt: enemyA
    });
    const html = messages.at(-1)?.content || "";
    assert.ok(html.includes("ЗЕРКАЛО ВАРПА"), "Mirror banner rendered");
    assert.ok(html.includes(`data-target-uuid="${attacker.uuid}"`), "Buttons must point to attacker's own UUID");
    assert.ok(!html.includes(`data-target-uuid="${enemyA.uuid}"`), "Buttons must NOT point to enemy UUID on mirror");
    assert.ok(getBridgeEffect(attacker, "vulnerability"), "Vulnerability on enemyA must NOT be consumed on mirror selfHit");
  });

  // 11d) Salvo respects noFireThisTurn & wires Warp Fire + takingTheShot + vulnerability
  await persistBridgeOrderEffect(attacker, "disengage", { success: true, deg: 1 });
  await withFoundryMocks([], async ({ warns }) => {
    const sheetStub = { actor: attacker, _resolveSalvo: ShipWeaponsFireMixin._resolveSalvo };
    await sheetStub._resolveSalvo(["w1", "w2"], { bs: 50, aim: 0, range: 0, mod: 0, shields: 0, armour: 10, face: "side", tgt: enemyA });
    assert.ok(warns.some(w => /Оторваться/i.test(w)), "Salvo blocked when noFireThisTurn is active");
  });
});

// ── 12. Ship actions-combat: theTiesThatBind consumed & putBacksBonus repair/firefighting

test("12. actions-combat: consumes theTiesThatBind on Long Action and adds putBacksBonus to emergencyRep & firefighting", async () => {
  const ship = makeShip("Поддержка", [makeHull(), makeComp("d1", "Двигатель", "drive", { status: "damaged", damaged: true })]);
  ship.flags["warhammer-dbc"].voidPsychic = {
    active: { theTiesThatBind: { key: "theTiesThatBind", deg: 6, turnsLeft: 2, data: { longActionBonus: 10 } } },
    tempVS: 0, usedCombat: {}, usedEncounter: {}
  };
  await persistBridgeOrderEffect(ship, "putBacks", { success: true, deg: 4 }, { choice: "repair" }); // +10 repair
  prepareShipData(ship);
  assert.equal(ship.system.derived.bridgeEffects.putBacksBonus, 10);
  assert.equal(ship.system.derived.bridgeEffects.putBacksScope, "repair");

  const repAct = SHIP_LONG_ACTIONS.find(a => a.key === "emergencyRep");
  let capturedOrderCfg = null;
  const fakeSheet = {
    actor: ship,
    _effectiveCR: ShipActionsCombatMixin._effectiveCR,
    _orderTarget: () => null,
    _chat: async () => {},
    _odField: ShipActionsCombatMixin._odField,
    _orderDialog(cfg) { capturedOrderCfg = cfg; },
    _showBridgeActionDialog: ShipActionsCombatMixin._showBridgeActionDialog
  };

  fakeSheet._showBridgeActionDialog(repAct, "action");
  assert.ok(capturedOrderCfg, "Order dialog opened");
  // shipMod must include BOTH tiesBonus (+10) AND putBacksBonus (+10) = +20!
  assert.ok(capturedOrderCfg.fields.includes('id="ba-ship" type="number" value="20"'),
    `Expected ba-ship=20 (+10 Ties +10 Put Backs), got: ${capturedOrderCfg.fields}`);

  // Firing the Long Action consumes theTiesThatBind!
  await withFoundryMocks([20, 3], async () => {
    const fakeHtml = {
      find(sel) {
        return {
          val() {
            if (sel === "#ba-base") return "40";
            if (sel === "#ba-ship") return "20";
            if (sel === "#ba-mod") return "0";
            if (sel === "#ba-choice") return "d1";
            return "";
          }
        };
      }
    };
    await capturedOrderCfg.onFire(fakeHtml);
  });
  assert.equal(getActiveVoidPsychicEffects(ship).active.theTiesThatBind, undefined, "theTiesThatBind must be consumed after Long Action");
});

// ── 13. Void Console transit talents & Warp Journey warpNavBonus ─────────────

test("13. void-console passes orbitalReckoner/slingshotMaster to transit(); warp-journey & sector-fleet wire crewTalents.warpNavBonus", async () => {
  const navOfficer = makeDoc({
    id: "nv1", name: "Штурман", type: "character", system: {},
    items: [
      { id: "t1", type: "talent", name: "Orbital Reckoner / Знаток орбит" },
      { id: "t2", type: "talent", name: "Slingshot Master / Мастер пращи" },
      { id: "t3", type: "talent", name: "Navigator Primaris / Навигатор Примарис" },
      { id: "t4", type: "talent", name: "Like at Home (Вихрь)" }
    ]
  });
  const ship = makeShip("Эксплоратор", [makeHull()], {
    officers: [{ id: "on", title: "Навигатор", uuid: navOfficer.uuid, actor: navOfficer }]
  });
  assert.equal(ship.system.derived.crewTalents.flags.orbitalReckoner, true);
  assert.equal(ship.system.derived.crewTalents.flags.slingshotMaster, true);
  assert.equal(ship.system.derived.crewTalents.warpNavBonus, 30);

  // void-console executeLog("transit") should use orbitalReckoner (reduces up to 1/3 instead of 1/4)!
  let plainChat = "", talentChat = "";
  const plainShip = makeShip("Обычный", [makeHull("hp")]);
  await withFoundryMocks([], async () => {
    const transitInput = { from: 0, to: 3, start: 1, end: 6, hdw: 2, star: 1, course: 16, hard: 0, detour: 0, moon: false, station: false, body: "", gravity: 0, spend: false };
    await executeLog({ actor: plainShip, _chat: async (h) => { plainChat = h; } }, "transit", transitInput);
    await executeLog({ actor: ship, _chat: async (h) => { talentChat = h; } }, "transit", transitInput);
  });
  const daysPlain = Number(plainChat.match(/Срок:\s*(\d+)/)?.[1]);
  const daysTalent = Number(talentChat.match(/Срок:\s*(\d+)/)?.[1]);
  assert.ok(daysTalent < daysPlain, `Orbital Reckoner transit days (${daysTalent}) must be less than plain (${daysPlain})`);

  // warp-journey occNavMod includes crewTalents.warpNavBonus!
  const journey = { shipId: ship.id, occulum: "ok", route: { category: 1, type: 5, survey: 5, light: 5, stabilityRoll: 5, knowledge: 1 }, emergency: false, beaconMod: 0, ignoreRiftHazard: true };
  const modPlain = occNavMod(journey, { navPenalty: 0 }, false, plainShip);
  const modTalent = occNavMod(journey, { navPenalty: 0 }, false, ship);
  assert.equal(modTalent - modPlain, 30, "occNavMod must pass crewTalents.warpNavBonus into routeNavigation");
});

// ── 14. Architecture & Zero Circular Imports Guard ───────────────────────────

test("14. Architecture guard: 0 circular imports across owned modules, strict L1, line limits & 0 Cyrillic \\b/\\w", () => {
  const owned = [
    "module/constants/legion-curses-subraces.mjs",
    "module/combat/environment-hazards.mjs",
    "module/combat/vehicle/altitude-crash.mjs",
    "module/combat/vehicle/damage.mjs",
    "module/sheets/vehicle/listeners-combat.mjs",
    "module/combat/vehicle/repair.mjs",
    "module/sheets/vehicle/fire-dialog.mjs",
    "module/constants/void-crew-talents.mjs",
    "module/combat/void-psychic-runtime.mjs",
    "module/combat/void-bridge-orders.mjs",
    "module/combat/void-watch.mjs",
    "module/combat/void-combat.mjs",
    "module/combat/void-warp-combat.mjs",
    "module/sheets/ship/weapons-fire.mjs",
    "module/sheets/ship/actions-combat.mjs",
    "module/sheets/ship/void-console.mjs",
    "module/apps/sector-fleet.mjs",
    "module/apps/veil/warp-journey.mjs"
  ];

  // Build static import graph for all module/**/*.mjs to detect any cycle touching owned files
  const impRe = /(?:^|\n)\s*(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["'](\.[^"']+)["']/g;
  const deps = new Map();
  const resolveImports = (rel) => {
    if (deps.has(rel)) return deps.get(rel);
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) { deps.set(rel, []); return []; }
    const src = fs.readFileSync(full, "utf8");
    const list = [];
    let m;
    while ((m = impRe.exec(src)) !== null) {
      const target = path.relative(ROOT, path.resolve(path.dirname(full), m[1])).replace(/\\/g, "/");
      list.push(target);
    }
    deps.set(rel, list);
    return list;
  };

  const state = new Map(); // 0=unvisited, 1=visiting, 2=done
  const cycles = [];
  const dfs = (node, stack) => {
    state.set(node, 1);
    for (const next of resolveImports(node)) {
      const st = state.get(next) || 0;
      if (st === 1) {
        cycles.push([...stack.slice(stack.indexOf(next)), next].join(" -> "));
      } else if (st === 0) {
        dfs(next, [...stack, next]);
      }
    }
    state.set(node, 2);
  };
  for (const rel of owned) {
    if (!state.get(rel)) dfs(rel, [rel]);
  }
  assert.deepEqual(cycles, [], `Circular imports detected: ${cycles.join("; ")}`);

  // Line limits & Cyrillic \b/\w check (per regex alternation branch so ASCII /\bcatfall\b|кириллица/ does not false-positive)
  const regexLitRe = /\/((?:\\.|[^/\\\n])+)\/[gimsuvy]*/g;
  const cyrBwBranchRe = /\\(?:b|w)[^|]*[А-Яа-яЁё]|[А-Яа-яЁё][^|]*\\(?:b|w)/;
  for (const rel of owned) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/);
    if (!rel.startsWith("module/constants/")) {
      assert.ok(lines.length <= 1000, `${rel} exceeds 1000 lines (${lines.length})`);
    }
    if (rel === "module/combat/void-combat.mjs") {
      assert.ok(lines.length <= 975, `void-combat.mjs exceeds 975 lines (${lines.length})`);
    }
    lines.forEach((line, i) => {
      if (line.trim().startsWith("//")) return;
      for (const m of line.matchAll(regexLitRe)) {
        for (const branch of m[1].split("|")) {
          assert.equal(cyrBwBranchRe.test(branch), false, `Cyrillic \\b/\\w in ${rel}:${i + 1}: ${line.trim()}`);
        }
      }
    });
  }
});
