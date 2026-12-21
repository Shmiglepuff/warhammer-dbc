// tests/v0839-tactical-combat-drop.test.mjs
// Комплексные юнит- и регрессионные тесты для Задач 2A (Тактическая геометрия,
// шаблоны, авто-дистанция/фланг/укрытие и Подавляющий огонь) и 2C (1-клик высадка десанта).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  computeTokenDistanceMeters,
  resolveDoomBCRangeBand,
  evaluateTacticalFlankAndOutnumber,
  evaluateTokenCover,
  collectTokensInTemplate,
  detectWeaponTemplateSpec,
  buildSuppressiveFirePlan,
  computeSuppressiveHits,
  buildSuppressiveChatHtml,
  executeSuppressiveFire,
  formatTacticalTelemetryText
} from "../module/combat/tactical-geometry.mjs";

import {
  DROP_CRAFT_PROFILES,
  computeDropScatter,
  computeFormationOffsets,
  collectDropCraftOptions,
  collectDeployableSquadActors,
  buildDropTelemetryChatHtml
} from "../module/sheets/ship/drop-assault.mjs";

const ROOT = process.cwd();

test("2A.1 computeTokenDistanceMeters converts pixels to meters across m and ft grids", () => {
  assert.equal(
    computeTokenDistanceMeters({ x: 0, y: 0 }, { x: 500, y: 0 }, { gridSize: 100, gridDistance: 2, units: "м" }),
    10
  );
  assert.equal(
    computeTokenDistanceMeters({ x: 0, y: 0 }, { x: 300, y: 400 }, { gridSize: 100, gridDistance: 2, units: "m" }),
    10
  );
  assert.equal(
    computeTokenDistanceMeters({ x: 0, y: 0 }, { x: 200, y: 0 }, { gridSize: 100, gridDistance: 5, units: "ft" }),
    3.05
  );
  assert.equal(
    computeTokenDistanceMeters({ x: 0, y: 0 }, { x: 200, y: 0 }, { gridSize: 100, gridDistance: 5, units: "фт" }),
    3.05
  );
  assert.equal(computeTokenDistanceMeters(null, { x: 0, y: 0 }), null);
  assert.equal(computeTokenDistanceMeters({ x: 50, y: 50 }, { x: 50, y: 50 }, { gridSize: 100, gridDistance: 2 }), 0);
});

test("2A.2 resolveDoomBCRangeBand returns canonical bands, Russian labels, and modifiers", () => {
  const pb = resolveDoomBCRangeBand(2, 100);
  assert.equal(pb.band, "pointBlank");
  assert.equal(pb.modifier, 30);
  assert.equal(pb.rzKey, "pb");
  assert.ok(pb.label.includes("упор"));

  const sh = resolveDoomBCRangeBand(50, 100);
  assert.equal(sh.band, "short");
  assert.equal(sh.modifier, 10);

  const std = resolveDoomBCRangeBand(100, 100);
  assert.equal(std.band, "standard");
  assert.equal(std.modifier, 0);

  const lg = resolveDoomBCRangeBand(200, 100);
  assert.equal(lg.band, "long");
  assert.equal(lg.modifier, -10);

  const ex = resolveDoomBCRangeBand(300, 100);
  assert.equal(ex.band, "extreme");
  assert.equal(ex.modifier, -30);

  const exGyro = resolveDoomBCRangeBand(300, 100, { gyroStabilized: true });
  assert.equal(exGyro.modifier, -10);

  const out = resolveDoomBCRangeBand(301, 100);
  assert.equal(out.band, "outOfRange");
  assert.equal(out.modifier, null);
  assert.equal(out.inRange, false);

  const sprayIn = resolveDoomBCRangeBand(25, 30, { isSpray: true });
  assert.equal(sprayIn.inRange, true);
  assert.equal(sprayIn.modifier, 0);
  assert.equal(resolveDoomBCRangeBand(35, 30, { isSpray: true }).inRange, false);

  const meleeIn = resolveDoomBCRangeBand(2, 2, { isMelee: true });
  assert.equal(meleeIn.inRange, true);
  assert.equal(meleeIn.modifier, 0);
  assert.equal(resolveDoomBCRangeBand(6, 2, { isMelee: true }).inRange, false);

  const thrownShort = resolveDoomBCRangeBand(6, 12, { isThrown: true });
  assert.equal(thrownShort.band, "short");
  assert.equal(thrownShort.modifier, 10);
});

test("2A.3 evaluateTacticalFlankAndOutnumber computes 2:1 (+10), 3:1 (+20), flank, rear, and melee firing", () => {
  const grid = { gridSize: 100, gridDistance: 2, units: "м" };
  const target = { id: "t1", center: { x: 500, y: 500 }, document: { disposition: -1, rotation: 0 } };
  const atk = { id: "a1", center: { x: 500, y: 600 }, document: { disposition: 1 } }; // south of target facing north -> rear!
  const allyOpp = { id: "a2", center: { x: 500, y: 400 }, document: { disposition: 1 } }; // north of target -> pincer 180 deg!
  const allySide = { id: "a3", center: { x: 600, y: 500 }, document: { disposition: 1 } }; // east of target
  const farAlly = { id: "a4", center: { x: 1200, y: 500 }, document: { disposition: 1 } };

  const solo = evaluateTacticalFlankAndOutnumber(atk, target, [atk, target, farAlly], { isMelee: true, grid });
  assert.equal(solo.outnumberBonus, 0);
  assert.equal(solo.isRearArc, true);
  assert.equal(solo.flankLabel, "Тыл");

  const twoOnOne = evaluateTacticalFlankAndOutnumber(atk, target, [atk, allyOpp, target, farAlly], { isMelee: true, grid });
  assert.equal(twoOnOne.friendlyCount, 2);
  assert.equal(twoOnOne.outnumberBonus, 10);
  assert.equal(twoOnOne.outnumberRatio, "2:1");
  assert.equal(twoOnOne.modCheckboxLabel, "Числ. перевес 2к1");
  assert.equal(twoOnOne.isFlanking, true);

  const threeOnOne = evaluateTacticalFlankAndOutnumber(atk, target, [atk, allyOpp, allySide, target], { isMelee: true, grid });
  assert.equal(threeOnOne.friendlyCount, 3);
  assert.equal(threeOnOne.outnumberBonus, 20);
  assert.equal(threeOnOne.outnumberRatio, "3:1");
  assert.equal(threeOnOne.modCheckboxLabel, "Числ. перевес 3к1");

  const rangedIntoMelee = evaluateTacticalFlankAndOutnumber(farAlly, target, [farAlly, allyOpp, target], { isMelee: false, grid });
  assert.equal(rangedIntoMelee.outnumberBonus, 0);
  assert.equal(rangedIntoMelee.shootingIntoMelee, true);
});

test("2A.4 evaluateTokenCover detects walls, open doors, partial cover, and token flags safely", () => {
  const a = { x: 0, y: 100 };
  const b = { x: 400, y: 100 };

  // No walls
  assert.deepEqual(evaluateTokenCover(a, b, { walls: [] }), { hasCover: false, coverAP: 0, label: "", source: "" });

  // Solid wall crossing line of fire
  const solidWall = { c: [200, 0, 200, 200], move: 20, sight: 20, door: 0, ds: 0 };
  const resSolid = evaluateTokenCover(a, b, { walls: [solidWall] });
  assert.equal(resSolid.hasCover, true);
  assert.equal(resSolid.coverAP, 16);

  // Open door does not grant cover
  const openDoor = { c: [200, 0, 200, 200], move: 20, sight: 20, door: 1, ds: 1 };
  assert.equal(evaluateTokenCover(a, b, { walls: [openDoor] }).hasCover, false);

  // Low/partial cover wall (move blocked, sight clear)
  const lowWall = { c: [200, 0, 200, 200], move: 20, sight: 0, door: 0, ds: 0 };
  const resLow = evaluateTokenCover(a, b, { walls: [lowWall] });
  assert.equal(resLow.hasCover, true);
  assert.equal(resLow.coverAP, 8);

  // Explicit coverAP flag on target token overrides weaker wall
  const tgtWithFlag = { document: { flags: { "warhammer-dbc": { coverAP: 12, coverLabel: "Бронедверь (AP 12)" } } } };
  const resFlag = evaluateTokenCover(a, b, { walls: [lowWall], targetToken: tgtWithFlag });
  assert.equal(resFlag.hasCover, true);
  assert.equal(resFlag.coverAP, 12);
  assert.equal(resFlag.label, "Бронедверь (AP 12)");
});

test("2A.5 collectTokensInTemplate handles circle (Blast), cone (Spray), and ray (Beam) sorted by distance", () => {
  const grid = { gridSize: 100, gridDistance: 2, units: "м" }; // 50 px per meter
  const tokens = [
    { id: "self", name: "Стрелок", center: { x: 0, y: 0 } },
    { id: "near", name: "Культист А", center: { x: 200, y: 0 } },   // 4 m East (0 deg)
    { id: "mid",  name: "Культист Б", center: { x: 400, y: 50 } },  // ~8.06 m East (~7.1 deg)
    { id: "side", name: "Культист В", center: { x: 0, y: 300 } },   // 6 m South (90 deg)
    { id: "far",  name: "Культист Г", center: { x: 1000, y: 0 } }   // 20 m East
  ];

  // Circle Blast(5) around (200, 0) -> near (0m), self (4m), mid (~4.12m); excludes side & far
  const blast = collectTokensInTemplate({ type: "circle", x: 200, y: 0, radiusMeters: 5 }, tokens, grid);
  assert.deepEqual(blast.map(m => m.id), ["near", "self", "mid"]);
  assert.ok(blast[0].distanceMeters <= blast[1].distanceMeters && blast[1].distanceMeters <= blast[2].distanceMeters);

  // 30° Spray Cone pointing East (0 deg), length 12 m, excluding shooter
  const cone = collectTokensInTemplate(
    { type: "cone", x: 0, y: 0, directionDeg: 0, distanceMeters: 12, angleDeg: 30 },
    tokens,
    { ...grid, excludeTokenId: "self" }
  );
  assert.deepEqual(cone.map(m => m.id), ["near", "mid"]);

  // Ray / Beam pointing East (0 deg), length 10 m, width 3 m (half-width 1.5 m -> catches near y=0 and mid y=1m, excludes side & far)
  const ray = collectTokensInTemplate(
    { type: "ray", x: 0, y: 0, directionDeg: 0, distanceMeters: 10, widthMeters: 3 },
    tokens,
    { ...grid, excludeTokenId: "self" }
  );
  assert.deepEqual(ray.map(m => m.id), ["near", "mid"]);
});

test("2A.6 Suppressive Fire plan, hits math, XSS-safe chat card, and execution with ammo consumption", async () => {
  const weapon = {
    name: "Тяжёлый Болтер <script>x</script>",
    system: { rof_full: 6, rof_semi: 0, magazineCur: 18, magazineMax: 60, attackBonus: 0, range: 150 },
    async update(patch) {
      if ("system.magazineCur" in patch) this.system.magazineCur = patch["system.magazineCur"];
    }
  };
  const actor = {
    name: "Девастатор <img onerror=1>",
    system: { characteristics: { bs: { total: 50 } } }
  };
  const targets = [
    { id: "e1", name: "Еретик <1>", document: { uuid: "Scene.1.Token.e1" }, actor: { uuid: "Actor.e1" } },
    { id: "e2", name: "Еретик 2", document: { uuid: "Scene.1.Token.e2" }, actor: { uuid: "Actor.e2" } }
  ];

  const plan = buildSuppressiveFirePlan({ actor, weapon, extraMod: 10, targetTokens: targets });
  assert.equal(plan.actionCost, "full");
  assert.equal(plan.bsMod, -20);
  assert.equal(plan.threshold, 40);
  assert.equal(plan.zoneAngleDeg, 45);
  assert.equal(plan.ammoCost, 6);
  assert.equal(plan.pinningMod, -20);
  assert.equal(plan.hitsForDoS(1, true), 1);
  assert.equal(plan.hitsForDoS(2, true), 1);
  assert.equal(plan.hitsForDoS(3, true), 2);
  assert.equal(plan.hitsForDoS(5, true), 3);
  assert.equal(plan.hitsForDoS(3, false), 0);
  assert.equal(computeSuppressiveHits(true, 20, 6), 6);

  // Fallback ammo cost = 10 when rof_full is 0
  const fallbackPlan = buildSuppressiveFirePlan({ actor, weapon: { system: { rof_full: 0 } }, bsBase: 40 });
  assert.equal(fallbackPlan.ammoCost, 10);

  const html = buildSuppressiveChatHtml(plan, { success: true, deg: 3 }, {
    actorName: actor.name,
    weaponName: weapon.name,
    rollTotal: 18,
    magAfter: 12,
    magMax: 60,
    hasMag: true
  });
  assert.ok(!html.includes("<script>x</script>"), "weapon name must be escaped");
  assert.ok(!html.includes("<img onerror=1>"), "actor name must be escaped");
  assert.ok(!html.includes("<1>"), "target name must be escaped");
  assert.ok(html.includes('data-act="wh-pinning-test"'));
  assert.ok(html.includes("Еретик &lt;1&gt;"));

  // Mock Roll & ChatMessage to test executeSuppressiveFire end-to-end
  const prevRoll = globalThis.Roll;
  const prevChat = globalThis.ChatMessage;
  const posted = [];
  globalThis.Roll = class {
    constructor(f) { this.formula = f; this.total = 15; }
    async evaluate() { return this; }
  };
  globalThis.ChatMessage = {
    getSpeaker: ({ actor: a }) => ({ alias: a?.name }),
    create: async (d) => { posted.push(d); return d; }
  };
  try {
    const exec = await executeSuppressiveFire(actor, weapon, { targetTokens: targets, extraMod: 10 });
    assert.equal(exec.ok, true);
    assert.equal(exec.hits, 2); // thr 40, roll 15 -> 3 DoS -> ceil(3/2)=2 hits
    assert.equal(weapon.system.magazineCur, 12); // 18 - 6
    assert.equal(posted.length, 1);
    assert.ok(posted[0].content.includes('data-act="wh-pinning-test"'));
  } finally {
    globalThis.Roll = prevRoll;
    globalThis.ChatMessage = prevChat;
  }

  // Telemetry formatting & template spec detection
  const spec = detectWeaponTemplateSpec({ system: { range: 100, weaponProps: [{ key: "blast", rating: 4 }] } });
  assert.equal(spec.hasTemplate, true);
  assert.equal(spec.blastMeters, 4);
  const tele = formatTacticalTelemetryText({
    rangeBand: resolveDoomBCRangeBand(24, 100),
    distMeters: 24,
    flank: { outnumberLabel: "Окружение 2:1 (+10)", flankLabel: "" },
    cover: { hasCover: true, coverAP: 8, label: "Частичное укрытие (AP 8)" },
    isMelee: false
  });
  assert.ok(tele.includes("24 м"));
  assert.ok(tele.includes("Короткая (+10)"));
  assert.ok(tele.includes("AP 8"));
});

test("2C.1 DROP_CRAFT_PROFILES & computeDropScatter cover pinpoint, drift, rough landing, and Warp mishap", () => {
  for (const key of ["dropPod", "assaultBoat", "lander", "gunship", "teleportarium"]) {
    assert.ok(DROP_CRAFT_PROFILES[key], `profile ${key} must exist`);
    assert.ok(DROP_CRAFT_PROFILES[key].label.length > 0);
  }

  // Pinpoint landing on high DoS
  const exact = computeDropScatter({ success: true, dos: 4, dof: 0, craftKey: "dropPod", rollDir10: 3, rollDist5: 5 });
  assert.equal(exact.scatterMeters, 0);
  assert.deepEqual(exact.offsetMeters, [0, 0]);
  assert.equal(exact.roughLanding, false);
  assert.equal(exact.warning, "");

  // Lander pinpoint even on 1 DoS
  const landerOk = computeDropScatter({ success: true, dos: 1, dof: 0, craftKey: "lander", rollDir10: 2, rollDist5: 4 });
  assert.equal(landerOk.scatterMeters, 0);

  // Failed Drop Pod -> rough landing + scatter in North direction (rollDir10=1 -> angle 0° -> dx=0, dy<0)
  const podFail = computeDropScatter({ success: false, dos: 0, dof: 2, craftKey: "dropPod", rollDir10: 1, rollDist5: 3 });
  assert.equal(podFail.roughLanding, true);
  assert.ok(podFail.scatterMeters > 0);
  assert.equal(podFail.dxMeters, 0);
  assert.ok(podFail.dyMeters < 0);
  assert.ok(podFail.warning.length > 0);

  // Teleportarium failure >= 2 DoF triggers Warp mishap warning
  const tpFail = computeDropScatter({ success: false, dos: 0, dof: 2, craftKey: "teleportarium", rollDir10: 3, rollDist5: 4 });
  assert.equal(tpFail.roughLanding, true);
  assert.equal(tpFail.warpMishap, true);
  assert.ok(/Варп/i.test(tpFail.warning));
});

test("2C.2 computeFormationOffsets arranges N squad tokens without overlapping", () => {
  assert.deepEqual(computeFormationOffsets(0, 100), []);
  assert.deepEqual(computeFormationOffsets(1, 100), [{ dx: 0, dy: 0 }]);

  for (const n of [2, 5, 8, 15]) {
    const pts = computeFormationOffsets(n, 100);
    assert.equal(pts.length, n);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].dx - pts[j].dx, pts[i].dy - pts[j].dy);
        assert.ok(d >= 98, `tokens ${i} and ${j} for n=${n} must not overlap (dist=${d})`);
      }
    }
  }
});

test("2C.3 collectDropCraftOptions, collectDeployableSquadActors, and XSS-safe drop telemetry card", () => {
  const shipActor = {
    id: "ship1",
    name: "Ударный Крейсер <Гнев>",
    system: {
      officers: [{ id: "o1", title: "Капитан", uuid: "Actor.pc1" }]
    },
    items: [
      { id: "c1", type: "smallCraft", name: "Эскадрилья «Акула»", system: { craftKind: "assaultBoat", qty: 2, cr: 10, strength: "full" } },
      { id: "c2", type: "smallCraft", name: "Погибший челнок", system: { craftKind: "support", qty: 1, strength: "destroyed" } }
    ]
  };

  const crafts = collectDropCraftOptions(shipActor);
  assert.ok(crafts.some(c => c.itemId === "c1" && c.craftKey === "assaultBoat"), "intact hangar smallCraft included");
  assert.ok(!crafts.some(c => c.itemId === "c2"), "destroyed smallCraft excluded");
  assert.ok(crafts.some(c => c.craftKey === "dropPod" && !c.fromHangar), "standard Drop Pod included");
  assert.ok(crafts.some(c => c.craftKey === "teleportarium" && !c.fromHangar), "standard Teleportarium included");

  const actors = [
    shipActor,
    { id: "pc1", uuid: "Actor.pc1", type: "character", name: "Брат Капитан", hasPlayerOwner: true },
    { id: "pc2", uuid: "Actor.pc2", type: "character", name: "Технодесантник", hasPlayerOwner: true },
    { id: "srv1", uuid: "Actor.srv1", type: "character", name: "Боевой Сервитор", hasPlayerOwner: false }
  ];
  const squad = collectDeployableSquadActors(shipActor, actors);
  assert.equal(squad.length, 3);
  assert.equal(squad[0].id, "pc1");
  assert.equal(squad[0].defaultChecked, true);
  assert.equal(squad[1].id, "pc2");
  assert.equal(squad[1].defaultChecked, true);
  assert.equal(squad[2].group, "cohort");

  const card = buildDropTelemetryChatHtml({
    shipName: shipActor.name,
    craftLabel: "Десантная капсула <b>1</b>",
    sceneName: "Орбитальный Док <script>2</script>",
    threshold: 55,
    rollTotal: 22,
    evalResult: { success: true, deg: 4 },
    scatter: computeDropScatter({ success: true, dos: 4, craftKey: "dropPod" }),
    deployedNames: ["Брат <А>", "Сервитор 01"]
  });
  assert.ok(!card.includes("<Гнев>"));
  assert.ok(!card.includes("<script>2</script>"));
  assert.ok(!card.includes("<А>"));
  assert.ok(card.includes("&lt;Гнев&gt;"));
});

test("Invariants: line-count < 1000, zero backdrop-filter, and required UI/sheet wiring present", () => {
  const touched = [
    "module/combat/tactical-geometry.mjs",
    "module/sheets/ship/drop-assault.mjs",
    "module/sheets/character/attack-dialog-view.mjs",
    "module/sheets/character/attack-dialog-wire.mjs",
    "module/sheets/character/attack-execute.mjs",
    "module/apps/action-wheel/sectors-char.mjs",
    "module/sheets/ship/hangar-craft.mjs",
    "templates/actor/ship/tab-hangar.hbs"
  ];
  for (const rel of touched) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `${rel} must exist`);
    const text = fs.readFileSync(full, "utf8");
    assert.ok(!/backdrop-filter/i.test(text), `${rel} must not contain backdrop-filter`);
    if (rel.endsWith(".mjs")) {
      const lines = text.split(/\r?\n/).length;
      assert.ok(lines < 1000, `${rel} must stay < 1000 lines (got ${lines})`);
    }
  }

  const viewSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/attack-dialog-view.mjs"), "utf8");
  assert.ok(viewSrc.includes("a3-tactical-telemetry"));
  assert.ok(viewSrc.includes("Цели в шаблоне"));
  assert.ok(viewSrc.includes("Подавляющий огонь"));

  const wheelSrc = fs.readFileSync(path.join(ROOT, "module/apps/action-wheel/sectors-char.mjs"), "utf8");
  assert.ok(wheelSrc.includes("Подавляющий огонь"));
  assert.ok(wheelSrc.includes("executeSuppressiveFire"));

  const hangarHbs = fs.readFileSync(path.join(ROOT, "templates/actor/ship/tab-hangar.hbs"), "utf8");
  assert.ok(hangarHbs.includes("ship-drop-assault"));
  assert.ok(hangarHbs.includes("Высадка десанта"));

  const hangarJs = fs.readFileSync(path.join(ROOT, "module/sheets/ship/hangar-craft.mjs"), "utf8");
  assert.ok(hangarJs.includes("openDropAssaultDialog"));
});
