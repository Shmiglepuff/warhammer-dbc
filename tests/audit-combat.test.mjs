import { prepareShipData } from "../module/data/derived/ship.mjs";
import { resolveBoardingCpCm } from "../module/combat/void-warp-combat.mjs";
import { tickBridgeEffectsAtTurnStart } from "../module/combat/void-bridge-orders.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { computeShipArcAndRange } from "../module/combat/void-combat.mjs";
import { tickShipFires } from "../module/combat/void-warp-combat.mjs";
import { persistBridgeOrderEffect } from "../module/combat/void-bridge-orders.mjs";
import { executeCompartmentDamageControl } from "../module/sheets/ship/damage-control.mjs";
import { _resolveRepair } from "../module/combat/vehicle/repair.mjs";
import { ShipWeaponsFireDialogMixin } from "../module/sheets/ship/weapons-fire-dialog.mjs";
import { attachDaemonMixins } from "../module/sheets/daemon/runtime.mjs";
import { attachDemonPrinceMixins } from "../module/sheets/demon-prince/runtime.mjs";
import { HordeRuntimeMethods } from "../module/sheets/horde/runtime.mjs";

function installGlobals(t, data) {
  for (const [key, value] of Object.entries(data)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }
}

test("Ремонт техники сообщает фактическую прибавку и отделяет снятые критические повреждения", async t => {
  const messages = [];
  installGlobals(t, {
    Roll: class { async evaluate() { return { total: 10 }; } },
    ChatMessage: { getSpeaker: () => ({}), create: async data => { messages.push(data.content); } },
    CONFIG: { sounds: {} },
    game: { settings: { get: () => "publicroll" } }
  });
  for (const [value, critical, delta] of [[9, 0, 1], [10, 0, 0], [0, 2, 10]]) {
    let patch;
    const actor = {
      type: "vehicle", name: "QA", system: { structure: { value, max: 10, critical } },
      update: async data => { patch = data; }
    };
    await _resolveRepair(actor, { skill: 90, per: 10, mod: 0, pace: 0, cond: 0 });
    assert.equal(patch["system.structure.value"], value + delta);
    assert.equal(patch["system.structure.critical"], 0);
    const msg = messages.at(-1);
    assert.ok(msg.includes("Восстановлено Структуры: <b>+" + delta + "</b>"));
    assert.equal(msg.includes("Снято критических повреждений: <b>2</b>"), critical === 2);
  }
});

test("Дальность корабля при сбое измерения сохраняет дугу орудия и корректно учитывает пустотную баллистику", t => {
  const canvas = {
    ready: true, scene: { grid: { units: "ПЕ" } }, dimensions: { size: 100, distance: 1 },
    grid: {}
  };
  installGlobals(t, { canvas });
  const actor = {
    system: { shipType: "frigate", derived: { crewTalents: { flags: { voidBallistics: true } } } },
    getActiveTokens: () => [{ center: { x: 0, y: 0 }, document: { rotation: 0 } }]
  };
  const measure = () => ShipWeaponsFireDialogMixin._fireGeometry.call({ actor },
    { system: { weapon: { arc: "port" } } }, { center: { x: 1500, y: 0 } }, 6);
  for (const distance of [null, undefined, -3, NaN, Infinity]) {
    canvas.grid.measurePath = () => ({ distance });
    const v = measure();
    assert.deepEqual([v.dist, v.band, v.arcOk, v.outOfRange], [15, -30, false, false]);
  }
  canvas.grid.measurePath = () => ({ distance: 0 });
  assert.equal(measure().band, 10);
  canvas.grid.measurePath = () => { throw Error("No grid"); };
  assert.equal(measure().dist, 15);
  canvas.dimensions.size = 0;
  const manual = measure();
  assert.deepEqual([manual.dist, manual.band, manual.arcOk], [null, null, false]);
});

test("Портреты орды и демонов получают текущую реализацию FilePicker при клике", t => {
  class Sheet {
    actor = { img: "old.webp" };
    isEditable = true;
  }
  class Prince extends Sheet {}
  attachDaemonMixins(Sheet);
  attachDemonPrinceMixins(Prince);
  const clicks = {};
  const html = {
    find(selector) {
      return {
        click() {},
        on(event, fn) { if (event === "click") clicks[selector] = fn; }
      };
    },
    querySelector(selector) {
      if (selector === ".horde-portrait") return { addEventListener(event, fn) { clicks[selector] = fn; } };
      return null;
    },
    querySelectorAll() { return []; }
  };
  const apps = {};
  installGlobals(t, { foundry: { applications: { apps } } });
  const demon = new Sheet();
  new Prince()._activateDemonPrinceListeners(html);
  HordeRuntimeMethods.prototype._activateHordeListeners.call(new Sheet(), html);
  const seen = [];
  apps.FilePicker = class {
    constructor(opts) { this.opts = opts; }
    browse() { seen.push("fallback " + this.opts.current); }
  };
  demon._pickAvatar();
  apps.FilePicker.implementation = class extends apps.FilePicker {
    browse() { seen.push("custom " + this.opts.current); }
  };
  clicks[".dp-sigil"]();
  clicks[".horde-portrait"]();
  demon._pickAvatar();
  assert.deepEqual(seen, ["fallback old.webp", "custom old.webp", "custom old.webp", "custom old.webp"]);
});

test("Пустотная баллистика и границы дальности совпадают в трекере и диалоге выстрела", t => {
  const origin = { center: { x: 0, y: 0 }, document: { rotation: 0 } };
  const flags = {};
  const actor = {
    type: "ship", items: [], system: { shipType: "frigate", derived: { crewTalents: { flags } } },
    getActiveTokens: () => [origin]
  };
  const item = { type: "component", system: { kind: "weapon", weapon: { wType: "macrobattery", arc: "star", range: 6 } } };
  installGlobals(t, { canvas: {
    ready: true, scene: { grid: { units: "ПЕ" } }, dimensions: { size: 100, distance: 1 },
    grid: { measurePath: () => ({ distance: NaN }) }
  } });
  for (const trained of [false, true]) {
    flags.voidBallistics = trained;
    for (const [px, band] of [[250,10],[300,0],[600,0],[601,-10],[1200,-10],[1201,-30],[1800,-30],[1801,-10]]) {
      const target = { center: { x: px, y: 0 } };
      const display = ShipWeaponsFireDialogMixin._fireGeometry.call({ actor }, item, target, 6);
      const tracking = computeShipArcAndRange(actor, origin, target).evaluateWeapon(item);
      const max = trained ? 1800 : 1200;
      for (const result of [display, tracking]) {
        assert.deepEqual([result.band, result.outOfRange, result.arcOk], [px > max ? -10 : band, px > max, true]);
      }
    }
  }
});

test("Аварийная служба и мостик сбрасывают срок только потушенного отсека, повторный пожар получает полный ход", async () => {
  const ns = "warhammer-dbc";
  const makeComp = id => ({
    id, name: id, type: "component", system: { kind: "hold", status: "fire" },
    async update(patch) { this.system.status = patch["system.status"]; this.system.damaged = patch["system.damaged"]; }
  });
  const a = makeComp("a"), b = makeComp("b");
  const actor = {
    type: "ship", system: { crew: { population: 50, morale: 50 } },
    items: [a, b], flags: { [ns]: {} },
    getFlag(scope, key) { return this.flags[scope][key]; },
    async setFlag(scope, key, value) { this.flags[scope][key] = value; }
  };
  const tick = () => tickShipFires(actor, { postChat: false, onTurnStart: true, cpRolls: [2,2], cmRolls: [3,3] });
  const timers = () => actor.getFlag(ns, "fireTurns");
  await tick();
  assert.deepEqual(timers(), { a: 1, b: 1 });
  for (const action of ["extinguish", "vent"]) {
    if (action === "extinguish") {
      const fail = await executeCompartmentDamageControl(actor, "a", action, {
        postChat: false, skipDialog: true, rollValue: 99, modOverride: -50
      });
      assert.equal(fail.success, false);
      assert.deepEqual(timers(), { a: 1, b: 1 });
    }
    const ok = await executeCompartmentDamageControl(actor, "a", action, {
      postChat: false, skipDialog: true, rollValue: 10, modOverride: 60
    });
    assert.equal(ok.success, true);
    assert.deepEqual(timers(), { b: 1 });
    a.system.status = "fire";
    b.system.status = "fire";
    const next = await tick();
    assert.deepEqual(next.damagedFromFire.map(x => x.id), ["b"]);
    assert.deepEqual(timers(), { a: 1 });
    await persistBridgeOrderEffect(actor, "firefighting", { success: true }, { choice: "a" });
    assert.deepEqual(timers(), {});
    a.system.status = "fire";
    b.system.status = "fire";
    await tick();
  }
});

test("Бонусы абордажа добавляются один раз и только на своей стороне", async () => {
  const ns = "warhammer-dbc";
  const ship = () => ({
    type: "ship", items: [], flags: { [ns]: {} },
    system: { crew: { population: 40, morale: 35 }, hullIntegrity: { value: 50 } },
    getFlag(scope, key) { return this.flags[scope][key]; },
    async setFlag(scope, key, value) { this.flags[scope][key] = value; }
  });
  const a = ship(), d = ship();
  const resolve = async (attack, defend) => resolveBoardingCpCm(attack, defend, {
    attackerDos: 1, defenderDos: 1, attackerSkill: 40, defenderSkill: 40,
    postChat: false, applyDamage: false, rng: () => 0
  });
  const officer = {
    type: "character", system: {}, items: [
      { type: "talent", name: "Boarder / Абордажник" },
      { type: "talent", name: "Disciplinary Officer / Офицер-дисциплинарий" }
    ]
  };
  d.system.officers = [{ id: "c", title: "Капитан", actor: officer }];
  await persistBridgeOrderEffect(d, "repelBoarders", { success: true, deg: 2 });
  await d.setFlag(ns, "voidPsychic", { active: { darkLabyrinth: { key: "darkLabyrinth", turnsLeft: 1 } } });
  prepareShipData(d);
  assert.equal(d.system.derived.crewMods.boardingDef, 50);
  assert.equal(d.system.derived.penalties.command, -5);
  assert.equal((await resolve(a,d)).defenderThreshold, 40 - 5 + 10 + 20 + 20);
  assert.equal((await resolve(d,a)).attackerThreshold, 40 - 5 + 10);
  await tickBridgeEffectsAtTurnStart(d);
  assert.equal((await resolve(a,d)).defenderThreshold, 40 - 5 + 10 + 20);
  await d.setFlag(ns, "voidPsychic", { active: { unseenStandard: { data: { boardingBonus: 15 } } } });
  assert.equal((await resolve(a,d)).defenderThreshold, 40 - 5 + 10);
  assert.equal((await resolve(d,a)).attackerThreshold, 40 - 5 + 10 + 15);
});
