// tests/v0839-ship-blueprint-damage.test.mjs
// Комплексные тесты Task 2B: интерактивный чертёж отсеков корабля, живые криты,
// сводка аварий, журнал повреждений (<=12), хук voidCombatFx и 1-click Damage Control.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  COMPARTMENT_HAZARDS,
  DAMAGE_LOG_MAX,
  normalizeCompartmentStatus,
  summarizeShipHazards,
  resolveDamageControlAction,
  pickCritCompartment,
  readShipDamageLog,
  appendShipDamageLog,
  buildDamageControlChatHtml,
  executeCompartmentDamageControl
} from "../module/sheets/ship/damage-control.mjs";
import {
  selectShipCritTargetComponent,
  applyShipCriticalToActor,
  applyShipCriticalHit
} from "../module/combat/void-combat.mjs";
import { buildBlueprint } from "../module/sheets/ship-blueprint.mjs";
import { KIND_LABELS } from "../module/sheets/ship/constants.mjs";

const ROOT = process.cwd();

function makeMockComponent(id, name, kind, status = "intact", extra = {}) {
  const comp = {
    id,
    name,
    type: "component",
    img: "icons/svg/cog.svg",
    system: {
      kind,
      status,
      damaged: status === "damaged" || status === "unpowered" || status === "destroyed",
      power: 2,
      space: 2,
      sp: 1,
      quality: "common",
      ...extra
    },
    async update(patch) {
      if ("system.status" in patch) this.system.status = patch["system.status"];
      if ("system.damaged" in patch) this.system.damaged = patch["system.damaged"];
      return this;
    }
  };
  return comp;
}

function makeMockShip(items, { id = "ship-alpha", name = "Неукротимый", rating = "Искусный" } = {}) {
  const list = items.slice();
  list.get = (itemId) => list.find(i => i.id === itemId) || null;
  const flags = { "warhammer-dbc": {} };
  return {
    id,
    name,
    type: "ship",
    isOwner: true,
    flags,
    system: {
      shipType: "cruiser",
      crew: { population: 80, morale: 80, rating },
      officers: [],
      derived: { chars: { voidShields: 2, armour: 18 } }
    },
    items: list,
    getFlag(ns, key) {
      return flags[ns]?.[key];
    },
    async setFlag(ns, key, val) {
      flags[ns] ??= {};
      flags[ns][key] = val;
      return this;
    },
    async update(patch) {
      if ("system.crew.population" in patch) this.system.crew.population = patch["system.crew.population"];
      if ("system.crew.morale" in patch) this.system.crew.morale = patch["system.crew.morale"];
      if ("flags.warhammer-dbc.damageLog" in patch) flags["warhammer-dbc"].damageLog = patch["flags.warhammer-dbc.damageLog"];
      return this;
    }
  };
}

function makeFullShip() {
  return makeMockShip([
    makeMockComponent("hull1", "Корпус «Лунный»", "hull", "intact"),
    makeMockComponent("br1", "Бронированный мостик", "bridge", "intact"),
    makeMockComponent("dr1", "Плазменный двигатель Сатурнин", "drive", "intact"),
    makeMockComponent("wp1", "Варп-двигатель Стрелов", "warp", "intact"),
    makeMockComponent("vs1", "Пустотные щиты", "voidShield", "intact"),
    makeMockComponent("au1", "Авгуры Марк-100", "augur", "intact"),
    makeMockComponent("ls1", "Жизнеобеспечение Витаэ", "lifeSustainer", "intact"),
    makeMockComponent("qt1", "Жилые палубы экипажа", "quarters", "intact"),
    makeMockComponent("w1", "Носовая макробатарея", "weapon", "intact", { weapon: { wType: "macrobattery", arc: "prow", strength: 4, damage: "1d10+2", crit: 5, range: 6 } }),
    makeMockComponent("hd1", "Грузовой отсек №2", "hold", "intact")
  ]);
}

test("1. COMPARTMENT_HAZARDS & summarizeShipHazards cover all 6 statuses accurately", () => {
  for (const key of ["intact", "damaged", "fire", "depressurized", "unpowered", "destroyed"]) {
    const h = COMPARTMENT_HAZARDS[key];
    assert.ok(h, `COMPARTMENT_HAZARDS.${key} must exist`);
    assert.equal(h.status, key);
    assert.ok(typeof h.label === "string" && h.label.length > 0);
    assert.ok(typeof h.icon === "string" && h.icon.startsWith("fa-"));
  }
  assert.equal(COMPARTMENT_HAZARDS.fire.cssClass, "is-fire");
  assert.equal(COMPARTMENT_HAZARDS.depressurized.cssClass, "is-depressurized");
  assert.equal(COMPARTMENT_HAZARDS.damaged.cssClass, "is-damaged");
  assert.equal(COMPARTMENT_HAZARDS.unpowered.cssClass, "is-unpowered");
  assert.equal(COMPARTMENT_HAZARDS.destroyed.cssClass, "is-destroyed");

  assert.equal(normalizeCompartmentStatus({ status: "intact", damaged: true }), "damaged");
  assert.equal(normalizeCompartmentStatus({ status: "fire", damaged: false }), "fire");
  assert.equal(normalizeCompartmentStatus({ status: "depressurized", damaged: false }), "depressurized");

  const ship = makeMockShip([
    makeMockComponent("h1", "Корпус", "hull", "damaged"), // hull ignored in compartment summary
    makeMockComponent("c1", "Мостик", "bridge", "fire"),
    makeMockComponent("c2", "Трюм", "hold", "depressurized"),
    makeMockComponent("c3", "Щиты", "voidShield", "unpowered"),
    makeMockComponent("c4", "Батарея", "weapon", "damaged"),
    makeMockComponent("c5", "Варп", "warp", "destroyed"),
    makeMockComponent("c6", "Авгуры", "augur", "intact")
  ]);

  const sum = summarizeShipHazards(ship);
  assert.equal(sum.total, 5);
  assert.equal(sum.fires, 1);
  assert.equal(sum.breaches, 1);
  assert.equal(sum.damaged, 1);
  assert.equal(sum.unpowered, 1);
  assert.equal(sum.destroyed, 1);
  assert.equal(sum.alerts.length, 5);
  // Sorted by severity descending: destroyed -> fire -> depressurized -> damaged -> unpowered
  assert.deepEqual(sum.alerts.map(a => a.status), ["destroyed", "fire", "depressurized", "damaged", "unpowered"]);
  assert.equal(sum.alerts[1].fixAction, "extinguish");
  assert.equal(sum.alerts[2].fixAction, "seal");
  assert.equal(sum.alerts[3].fixAction, "repair");
  assert.equal(sum.alerts[4].fixAction, "repower");
});

test("2. resolveDamageControlAction maps all 4 core actions + DoS upgrade + destroyed guard", () => {
  const ext1 = resolveDamageControlAction("fire", "extinguish", 1);
  assert.equal(ext1.mod, 0);
  assert.equal(ext1.nextStatus, "damaged");
  assert.match(ext1.label, /Потушить/);

  const ext2 = resolveDamageControlAction("fire", "extinguish", 2);
  assert.equal(ext2.nextStatus, "intact");

  const vent = resolveDamageControlAction("fire", "vent", 1);
  assert.equal(vent.instant, true);
  assert.equal(vent.nextStatus, "depressurized");

  const seal = resolveDamageControlAction("depressurized", "seal");
  assert.equal(seal.mod, 0);
  assert.equal(seal.nextStatus, "intact");
  assert.match(seal.skillHint, /Tech-Use|Техумение/i);

  const repower = resolveDamageControlAction("unpowered", "repower");
  assert.equal(repower.mod, 10);
  assert.equal(repower.nextStatus, "intact");

  const repair = resolveDamageControlAction("damaged", "repair");
  assert.equal(repair.mod, 0);
  assert.equal(repair.nextStatus, "intact");

  assert.equal(resolveDamageControlAction("destroyed", "repair"), null);
  assert.equal(resolveDamageControlAction("intact", "repair"), null);
  assert.equal(resolveDamageControlAction("fire", "seal"), null);
});

test("3. pickCritCompartment maps rolls 1..12 to canonical compartments and never picks hull/destroyed", () => {
  const ship = makeFullShip();
  const rng0 = () => 0;

  const r1 = pickCritCompartment(ship, 1, rng0);
  assert.equal(r1.nextStatus, "depressurized");
  assert.ok(["lifeSustainer", "quarters", "hold"].includes(r1.component.system.kind));
  assert.equal(r1.hazardLabel, COMPARTMENT_HAZARDS.depressurized.label);

  const r2 = pickCritCompartment(ship, 2, rng0);
  assert.equal(r2.nextStatus, "damaged");
  assert.notEqual(r2.component.system.kind, "hull");

  const r3 = pickCritCompartment(ship, 3, rng0);
  assert.equal(r3.component.id, "au1");
  assert.equal(r3.nextStatus, "damaged");

  const r4 = pickCritCompartment(ship, 4, rng0);
  assert.equal(r4.component.id, "dr1");
  assert.equal(r4.nextStatus, "damaged");

  const r5 = pickCritCompartment(ship, 5, rng0);
  assert.equal(r5.nextStatus, "fire");
  assert.ok(!["bridge", "drive", "warp", "hull"].includes(r5.component.system.kind));

  const r6 = pickCritCompartment(ship, 6, rng0);
  assert.equal(r6.component.id, "dr1");
  assert.equal(r6.nextStatus, "damaged");

  const r7 = pickCritCompartment(ship, 7, rng0);
  assert.equal(r7.nextStatus, "unpowered");
  assert.ok(["voidShield", "weapon", "augur", "lifeSustainer"].includes(r7.component.system.kind));

  const r8 = pickCritCompartment(ship, 8, rng0);
  assert.equal(r8.component.id, "br1");
  assert.equal(r8.nextStatus, "damaged");

  const r9 = pickCritCompartment(ship, 9, rng0);
  assert.equal(r9.nextStatus, "depressurized");
  assert.notEqual(r9.component.system.kind, "bridge");

  const r10 = pickCritCompartment(ship, 10, rng0);
  assert.equal(r10.nextStatus, "damaged");
  assert.notEqual(r10.component.system.kind, "bridge");

  const r11 = pickCritCompartment(ship, 11, rng0);
  assert.equal(r11.nextStatus, "destroyed");
  assert.equal(r11.component.id, "dr1");

  const r12 = pickCritCompartment(ship, 12, rng0);
  assert.equal(r12.nextStatus, "destroyed");
  assert.equal(r12.component.id, "wp1");
});

test("4. void-combat integration: updates compartment status, caps damageLog at 12, and fires safe voidCombatFx hook", async () => {
  assert.equal(applyShipCriticalHit, applyShipCriticalToActor);
  const ship = makeFullShip();
  const events = [];
  const prevHooks = globalThis.Hooks;
  globalThis.Hooks = {
    callAll(name, payload) {
      events.push({ name, payload });
      if (events.length === 2) throw new Error("Simulated 3D listener crash");
    }
  };

  try {
    // Crit 5 -> fire on non-protected compartment
    const c5 = await applyShipCriticalHit(ship, 5, { attackerId: "raider-1", postChat: false, rng: () => 0 });
    assert.equal(c5.ok, true);
    assert.equal(c5.status, "fire");
    const hitComp = ship.items.get(c5.componentId);
    assert.equal(hitComp.system.status, "fire");
    assert.equal(events.length, 1);
    assert.equal(events[0].name, "warhammer-dbc.voidCombatFx");
    assert.equal(events[0].payload.attackerId, "raider-1");
    assert.equal(events[0].payload.targetId, ship.id);
    assert.equal(events[0].payload.critStatus, "fire");

    // Crit 8 -> bridge damaged even when hook listener throws!
    const c8 = await applyShipCriticalToActor(ship, 8, { attackerId: "raider-1", postChat: false, rng: () => 0 });
    assert.equal(c8.ok, true);
    assert.equal(c8.componentId, "br1");
    assert.equal(ship.items.get("br1").system.status, "damaged");
    assert.equal(ship.items.get("br1").system.damaged, true);

    // Append 14 more entries -> damageLog strictly capped at 12
    for (let i = 1; i <= 14; i++) {
      await appendShipDamageLog(ship, {
        ts: 1000 + i,
        compId: "hd1",
        compName: `Отсек #${i}`,
        status: "damaged",
        critRoll: 2,
        note: `Запись ${i}`
      });
    }
    const rawFlag = ship.getFlag("warhammer-dbc", "damageLog");
    assert.equal(rawFlag.length, DAMAGE_LOG_MAX);
    assert.equal(rawFlag[rawFlag.length - 1].note, "Запись 14");
    const logView = readShipDamageLog(ship);
    assert.equal(logView.length, DAMAGE_LOG_MAX);
    assert.equal(logView[0].note, "Запись 14"); // newest first
  } finally {
    globalThis.Hooks = prevHooks;
  }
});

test("5. executeCompartmentDamageControl rolls 1d100, transitions statuses, logs resolution, and escapes HTML", async () => {
  const ship = makeFullShip();
  const chatPosts = [];
  const prevChat = globalThis.ChatMessage;
  globalThis.ChatMessage = {
    getSpeaker: ({ actor }) => ({ alias: actor.name }),
    async create(data) { chatPosts.push(data); return data; }
  };

  try {
    // 5a) Fire extinguished with 1 DoS -> fire becomes damaged
    const qt = ship.items.get("qt1");
    qt.system.status = "fire";
    const r1 = await executeCompartmentDamageControl(ship, "qt1", "extinguish", {
      skipDialog: true,
      rollValue: 38 // CR=40, mod=0 -> thr=40, 38 => 1 DoS
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.success, true);
    assert.equal(r1.dos, 1);
    assert.equal(r1.nextStatus, "damaged");
    assert.equal(qt.system.status, "damaged");
    assert.equal(qt.system.damaged, true);

    // 5b) Repair failure leaves damaged unchanged
    const rFail = await executeCompartmentDamageControl(ship, "qt1", "repair", {
      skipDialog: true,
      rollValue: 92 // > 40 => fail
    });
    assert.equal(rFail.ok, true);
    assert.equal(rFail.success, false);
    assert.equal(qt.system.status, "damaged");

    // 5c) Repair success with Tech-Priest crewActor restores intact & clears damaged flag
    const techPriest = {
      id: "tp1",
      name: "Магос <script>alert(1)</script>",
      system: { skills: { techUse: { total: 65 } }, characteristics: { int: { total: 50 } } }
    };
    const rRep = await executeCompartmentDamageControl(ship, "qt1", "repair", {
      crewActor: techPriest,
      skipDialog: true,
      rollValue: 25 // thr=65 -> 5 DoS
    });
    assert.equal(rRep.ok, true);
    assert.equal(rRep.success, true);
    assert.equal(rRep.threshold, 65);
    assert.equal(qt.system.status, "intact");
    assert.equal(qt.system.damaged, false);

    // 5d) Fire extinguished with 2+ DoS jumps directly to intact
    const hd = ship.items.get("hd1");
    hd.system.status = "fire";
    const rExt2 = await executeCompartmentDamageControl(ship, "hd1", "extinguish", {
      skipDialog: true,
      rollValue: 12 // thr=40 -> 3 DoS => intact!
    });
    assert.equal(rExt2.success, true);
    assert.equal(rExt2.nextStatus, "intact");
    assert.equal(hd.system.status, "intact");
    assert.equal(hd.system.damaged, false);

    // 5e) Depressurized -> seal -> intact
    const ls = ship.items.get("ls1");
    ls.system.status = "depressurized";
    const rSeal = await executeCompartmentDamageControl(ship, "ls1", "seal", { skipDialog: true, rollValue: 20 });
    assert.equal(rSeal.success, true);
    assert.equal(ls.system.status, "intact");

    // 5f) Unpowered -> repower (+10 bonus -> thr 50) -> intact
    const vs = ship.items.get("vs1");
    vs.system.status = "unpowered";
    vs.system.damaged = true;
    const rPow = await executeCompartmentDamageControl(ship, "vs1", "repower", { skipDialog: true, rollValue: 48 });
    assert.equal(rPow.threshold, 50);
    assert.equal(rPow.success, true);
    assert.equal(vs.system.status, "intact");
    assert.equal(vs.system.damaged, false);

    // 5g) XSS safety in posted chat card and pure HTML builder
    assert.ok(chatPosts.length >= 5);
    const xssPost = chatPosts.find(p => p.content.includes("Магос"));
    assert.ok(xssPost);
    assert.ok(!xssPost.content.includes("<script>alert(1)</script>"));
    assert.ok(xssPost.content.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));

    const rawCard = buildDamageControlChatHtml({
      shipName: "<img src=x onerror=1>",
      compName: "<b>Отсек</b>",
      actionLabel: "Ремонт",
      actorLabel: "Офицер",
      skillLabel: "Tech-Use +0",
      roll: 15,
      threshold: 50,
      dos: 4,
      success: true,
      prevStatus: "damaged",
      nextStatus: "intact",
      flavor: "<svg onload=alert(1)>"
    });
    assert.ok(!rawCard.includes("<img src=x onerror=1>"));
    assert.ok(!rawCard.includes("<svg onload=alert(1)>"));
    assert.ok(rawCard.includes("&lt;img src=x onerror=1&gt;"));

    // 5h) Resolutions recorded in flags.warhammer-dbc.damageLog
    const log = readShipDamageLog(ship);
    assert.ok(log.length >= 4);
  } finally {
    globalThis.ChatMessage = prevChat;
  }
});

test("6. buildBlueprint enriches pins, inspector, hazards summary, and recentDamageLog", async () => {
  const ship = makeFullShip();
  ship.items.get("br1").system.status = "fire";
  ship.items.get("hd1").system.status = "depressurized";
  ship.items.get("vs1").system.status = "unpowered";
  ship.items.get("au1").system.status = "damaged";
  ship.items.get("wp1").system.status = "destroyed";
  await appendShipDamageLog(ship, { ts: Date.now(), compId: "br1", compName: "Бронированный мостик", status: "fire", critRoll: 5, note: "Пожар!" });

  const bp = buildBlueprint(ship, KIND_LABELS, { t: "node", id: "br1" }, {});
  assert.equal(bp.hazards.total, 5);
  assert.equal(bp.hazards.fires, 1);
  assert.equal(bp.hazards.breaches, 1);
  assert.equal(bp.recentDamageLog.length, 1);

  const pinById = (id) => bp.pins.find(p => p.id === id);
  assert.equal(pinById("br1").hazardClass, "is-fire");
  assert.equal(pinById("br1").hazardBadge, "Пожар!");
  assert.ok(pinById("br1").hazardIcon.startsWith("fa-"));
  assert.ok(pinById("br1").fixActions.some(a => a.key === "extinguish"));
  assert.equal(pinById("hd1").hazardClass, "is-depressurized");
  assert.equal(pinById("vs1").hazardClass, "is-unpowered");
  assert.equal(pinById("au1").hazardClass, "is-damaged");
  assert.equal(pinById("wp1").hazardClass, "is-destroyed");
  assert.equal(pinById("wp1").fixActions.length, 0);

  assert.equal(bp.insp.id, "br1");
  assert.equal(bp.insp.hazardClass, "is-fire");
  assert.ok(bp.insp.fixActions.some(a => a.key === "extinguish"));

  // Guard against mock actors whose getFlag returns non-array (e.g. boolean true)
  const legacyMock = { ...ship, getFlag: () => true };
  assert.deepEqual(readShipDamageLog(legacyMock), []);
});

test("7. Template, shipyard wiring, CSS invariants (zero backdrop-filter, GPU-only), and <1000 line budget", () => {
  const tpl = fs.readFileSync(path.join(ROOT, "templates/actor/ship/tab-shipyard.hbs"), "utf8");
  assert.ok(tpl.includes("Аварийная сводка отсеков"), "tab-shipyard.hbs must render emergency hazard strip");
  assert.ok(tpl.includes("yd-haz-pill"), "tab-shipyard.hbs must render clickable alert pills");
  assert.ok(tpl.includes("yd-pin-fx"), "tab-shipyard.hbs must render animated pin hazard halo");
  assert.ok(tpl.includes("data-bp-dc="), "tab-shipyard.hbs must render 1-click Damage Control buttons");

  const ydJs = fs.readFileSync(path.join(ROOT, "module/sheets/ship/shipyard.mjs"), "utf8");
  assert.ok(ydJs.includes("[data-bp-dc]") && ydJs.includes("executeCompartmentDamageControl"), "shipyard.mjs must wire [data-bp-dc]");

  const css = fs.readFileSync(path.join(ROOT, "styles/cog/cog-ship.css"), "utf8");
  for (const cls of [".yd-haz-strip", ".yd-haz-pill", ".yd-mark.is-fire", ".yd-mark.is-depressurized", ".yd-mark.is-damaged", ".yd-mark.is-unpowered", ".yd-mark.is-destroyed", "@keyframes ydFirePulse", "@keyframes ydBreachPulse", "@keyframes ydSparkPulse"]) {
    assert.ok(css.includes(cls), `cog-ship.css must define ${cls}`);
  }
  assert.ok(!/backdrop-filter\s*:/i.test(css), "cog-ship.css must contain zero backdrop-filter");
  assert.ok(!/Consolas/i.test(css), "cog-ship.css must contain zero Consolas");

  for (const rel of [
    "module/sheets/ship/damage-control.mjs",
    "module/sheets/ship-blueprint.mjs",
    "module/combat/void-combat.mjs",
    "module/sheets/ship/shipyard.mjs"
  ]) {
    const lines = fs.readFileSync(path.join(ROOT, rel), "utf8").split(/\r?\n/).length;
    assert.ok(lines < 1000, `${rel} must stay strictly < 1,000 lines (got ${lines})`);
  }
});
