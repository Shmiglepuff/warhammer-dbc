import test from "node:test";
import assert from "node:assert/strict";

import {
  generateSystem, buildManualCelestialBody, BODY_TYPES, ZONES
} from "../module/constants/star-system.mjs";
import { layoutSystem } from "../module/apps/sector/system-layout.mjs";
import {
  SYS_TOOLS, SYS_TOOL_HOTKEYS, canHostSatellite, computeOrbitPlacement,
  sysToolHint, renderSystemEditorPanel
} from "../module/apps/sector/system-editor.mjs";
import { CX, CY } from "../module/apps/sector/system-look.mjs";

function mockActor(id, name, bodies) {
  const items = bodies.map(b => ({
    id: b._id || b.id,
    type: "celestialBody",
    name: b.name,
    system: b.system
  }));
  items.get = bid => items.find(i => i.id === bid) || null;
  return { id, name, type: "starSystem", system: {}, items };
}

test("generateSystem honors exact bodyCount and guaranteedBodies (gas giants, belts, anomalies, worldClasses)", () => {
  const sys = generateSystem({
    stars: 1,
    bodyCount: 9,
    guaranteedBodies: {
      gasGiant: 2,
      asteroidBelt: 1,
      station: 1,
      derelict: 1,
      warpGate: 1,
      dustCloud: 1,
      anomaly: 2
    },
    inhabitants: ["imperium"],
    worldClasses: ["hive", "forge"],
    anomalies: "none",
    encounters: "none",
    useNames: true
  });

  const nonStarPrimary = sys.bodies.filter(b => b.system.bodyType !== "star" && b.system.bodyType !== "moon");
  const gasGiants = sys.bodies.filter(b => b.system.bodyType === "gasGiant");
  const belts = sys.bodies.filter(b => b.system.bodyType === "asteroidBelt");
  const stations = sys.bodies.filter(b => b.system.bodyType === "station");
  const derelicts = sys.bodies.filter(b => b.system.bodyType === "derelict");
  const gates = sys.bodies.filter(b => b.system.bodyType === "warpGate");
  const clouds = sys.bodies.filter(b => b.system.bodyType === "dustCloud");
  const anomalies = sys.bodies.filter(b => b.system.bodyType === "anomaly");
  const hives = sys.bodies.filter(b => b.system.worldClass === "hive");
  const forges = sys.bodies.filter(b => b.system.worldClass === "forge");

  assert.ok(gasGiants.length >= 2, `expected >= 2 gas giants, got ${gasGiants.length}`);
  assert.ok(belts.length >= 1, `expected >= 1 asteroid belt, got ${belts.length}`);
  assert.ok(stations.length >= 1, `expected >= 1 station, got ${stations.length}`);
  assert.ok(derelicts.length >= 1, `expected >= 1 derelict, got ${derelicts.length}`);
  assert.ok(gates.length >= 1, `expected >= 1 warpGate, got ${gates.length}`);
  assert.ok(clouds.length >= 1, `expected >= 1 dustCloud, got ${clouds.length}`);
  assert.ok(anomalies.length >= 2, `expected >= 2 guaranteed anomalies, got ${anomalies.length}`);
  assert.ok(hives.length >= 1, "expected guaranteed hive world");
  assert.ok(forges.length >= 1, "expected guaranteed forge world");
  assert.ok(nonStarPrimary.length >= 9, `expected >= 9 orbital bodies, got ${nonStarPrimary.length}`);

  // Точное малое число без населения и встреч даёт ровно заданное число орбитальных тел
  const exactUninhab = generateSystem({
    stars: 1,
    bodyCount: 5,
    inhabitants: ["uninhabited"],
    anomalies: "none",
    encounters: "none"
  });
  const orbOnly = exactUninhab.bodies.filter(b => b.system.bodyType !== "star" && b.system.bodyType !== "moon");
  assert.equal(orbOnly.length, 5, "exact bodyCount=5 uninhabited must produce exactly 5 primary orbital bodies");
});

test("buildManualCelestialBody builds rich bodies and preserves explicit orbit fields without null->0 coercion", () => {
  const star = buildManualCelestialBody({ bodyType: "star", starClass: "blueGiant", starGroup: 1, name: "Аквила-Б" });
  assert.equal(star.system.bodyType, "star");
  assert.equal(star.system.starClass, "blueGiant");
  assert.equal(star.system.starGroup, 1);
  assert.equal(star.name, "Аквила-Б");

  const planet = buildManualCelestialBody({
    bodyType: "planet",
    zone: "primaryBiosphere",
    parentId: star._id,
    worldClass: "hive",
    allegiance: "imperial",
    rings: true,
    orbitOrder: 420,
    orbitAngle: 135,
    orbitPos: [812.4, 590.6]
  });
  assert.equal(planet.system.bodyType, "planet");
  assert.equal(planet.system.worldClass, "hive");
  assert.equal(planet.system.allegiance, "imperial");
  assert.equal(planet.system.orbitOrder, 420);
  assert.equal(planet.system.orbitAngle, 135);
  assert.deepEqual(planet.system.orbitPos, [812, 591]);
  assert.ok(planet.system.orbitalFeatures.includes("кольца"));
  assert.ok(planet.system.resources && typeof planet.system.resources === "object");

  const nullOrbit = buildManualCelestialBody({
    bodyType: "gasGiant",
    zone: "outerReaches",
    orbitOrder: null,
    orbitAngle: null
  });
  assert.equal(nullOrbit.system.orbitOrder, undefined, "null orbitOrder must not coerce to 0");
  assert.equal(nullOrbit.system.orbitAngle, undefined, "null orbitAngle must not coerce to 0");
});

test("layoutSystem populates o.moons, habitable zone bioIn/bioOut, custom orbitOrder, orbitAngle, and orbitPos", () => {
  const starId = "star0001";
  const pInner = "plan0001";
  const pOuter = "plan0002";
  const pMid = "plan0003";
  const m1 = "moon0001";
  const stOrb = "stat0001";
  const anom = "anom0001";

  const actor = mockActor("sys0001", "Тест-Орбита", [
    { _id: starId, name: "Сол-Прим", system: { bodyType: "star", starClass: "yellowDwarf", starGroup: 0, scouted: true } },
    { _id: pOuter, name: "Дальняя", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, orbitOrder: 850, orbitAngle: 210, scouted: true } },
    { _id: pInner, name: "Ближняя", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, orbitOrder: 120, orbitAngle: 45, scouted: true } },
    { _id: pMid, name: "Средняя", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, orbitOrder: 500, scouted: true } },
    { _id: m1, name: "Луна-Альфа", system: { bodyType: "moon", zone: "primaryBiosphere", parentId: pInner, orbitAngle: 90, scouted: true } },
    { _id: stOrb, name: "Орбиталь-7", system: { bodyType: "station", zone: "primaryBiosphere", parentId: pInner, scouted: true } },
    { _id: anom, name: "Разлом Тета", system: { bodyType: "anomaly", zone: "outerReaches", parentId: starId, orbitPos: [920, 410], scouted: true } }
  ]);

  const lay = layoutSystem(actor, true);
  const g0 = lay.groups[0];
  assert.equal(g0.bioIn, lay.zoneR.primaryBiosphere[0]);
  assert.equal(g0.bioOut, lay.zoneR.primaryBiosphere[1]);
  assert.ok(g0.bioOut > g0.bioIn + 15);

  // Проверка порядка орбит по orbitOrder
  const bioIds = g0.orbits.map(o => o.b.id);
  assert.deepEqual(bioIds, [pInner, pMid, pOuter]);
  assert.equal(g0.orbits[0].a0, 45);
  assert.equal(g0.orbits[2].a0, 210);

  // Проверка спутников (луна + станция на орбите планеты pInner)
  const innerRec = g0.orbits[0];
  assert.equal(innerRec.moons.length, 2, "planet must carry both moon and orbital station in rec.moons");
  assert.ok(innerRec.moons.some(m => m.b.id === m1 && m.a0 === 90));
  assert.ok(innerRec.moons.some(m => m.b.id === stOrb));

  // Статический объект с orbitPos встаёт ровно в указанные координаты
  const anomSt = lay.statics.find(s => s.b.id === anom);
  assert.ok(anomSt);
  assert.equal(anomSt.x, 920);
  assert.equal(anomSt.y, 410);
});

test("computeOrbitPlacement maps click coords to exact zone, orbitOrder, angle, and planet satellite attachment", () => {
  const starId = "star1";
  const hostId = "planet1";
  const actor = mockActor("sys2", "Рэнос", [
    { _id: starId, name: "Рэнос-Альфа", system: { bodyType: "star", starClass: "yellowDwarf", starGroup: 0, scouted: true } },
    { _id: hostId, name: "Рэнос II", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, scouted: true } }
  ]);
  const lay = layoutSystem(actor, true);
  const hostBody = actor.items.get(hostId);

  assert.equal(canHostSatellite(hostBody), true);
  assert.equal(canHostSatellite(actor.items.get(starId)), false);

  // Клик во Внутренний Котёл (вверх от звезды → угол 0°)
  const rInner = (lay.zoneR.innerCauldron[0] + lay.zoneR.innerCauldron[1]) / 2;
  const plInner = computeOrbitPlacement(lay, 0, -rInner, null, "planet");
  assert.equal(plInner.zone, "innerCauldron");
  assert.equal(plInner.bodyType, "planet");
  assert.equal(plInner.parentId, starId);
  assert.equal(plInner.orbitAngle, 0);
  assert.equal(plInner.asSatellite, false);
  assert.ok(plInner.orbitOrder >= 0 && plInner.orbitOrder <= 1000);
  assert.deepEqual(plInner.orbitPos, [CX, Math.round(CY - rInner)]);

  // Клик в Первичную Биосферу (вправо → угол 90°)
  const rBio = (lay.zoneR.primaryBiosphere[0] + lay.zoneR.primaryBiosphere[1]) / 2;
  const plBio = computeOrbitPlacement(lay, rBio, 0, null, "gasGiant");
  assert.equal(plBio.zone, "primaryBiosphere");
  assert.equal(plBio.bodyType, "gasGiant");
  assert.equal(plBio.orbitAngle, 90);

  // Клик во Внешние Пределы
  const rOut = lay.zoneR.outerReaches[0] + 60;
  const plOut = computeOrbitPlacement(lay, 0, rOut, null, "anomaly");
  assert.equal(plOut.zone, "outerReaches");
  assert.equal(plOut.orbitAngle, 180);

  // Клик ПРЯМО ПО ПЛАНЕТЕ инструментом «Планета» → автоматически становится спутником (moon)!
  const plSat = computeOrbitPlacement(lay, rBio, 0, hostBody, "planet");
  assert.equal(plSat.asSatellite, true);
  assert.equal(plSat.bodyType, "moon");
  assert.equal(plSat.parentId, hostId);
  assert.equal(plSat.zone, "primaryBiosphere");

  // Клик по планете инструментом «Станция» → станция на орбите этой планеты!
  const plSatStation = computeOrbitPlacement(lay, rBio, 0, hostBody, "station");
  assert.equal(plSatStation.asSatellite, true);
  assert.equal(plSatStation.bodyType, "station");
  assert.equal(plSatStation.parentId, hostId);

  // Клик звездой близко к центру vs далеко
  const plStarClose = computeOrbitPlacement(lay, 40, 0, null, "star");
  assert.equal(plStarClose.bodyType, "star");
  assert.equal(plStarClose.starGroup, 0);
  const plStarWide = computeOrbitPlacement(lay, rOut + 120, 0, null, "star");
  assert.equal(plStarWide.bodyType, "star");
  assert.ok(plStarWide.starGroup >= 1);
});

test("System Editor UI helpers render 16 tools, hotkeys, hints, and inline selected body controls", () => {
  assert.equal(SYS_TOOLS.length, 16);
  for (const t of SYS_TOOLS) {
    assert.ok(SYS_TOOL_HOTKEYS[t.keycap.toLowerCase()] === t.key, `Missing hotkey for ${t.key}`);
    const hint = sysToolHint(t.key);
    assert.ok(hint.includes("sx-hint-tx"), `Hint missing wrapper for ${t.key}`);
  }

  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: true } };
    const starId = "st1", plId = "pl1";
    const actor = mockActor("sys3", "Феррум-Ноктис", [
      { _id: starId, name: "Феррум", system: { bodyType: "star", starClass: "redGiant", starGroup: 0, scouted: true } },
      { _id: plId, name: "Ноктис IV", system: { bodyType: "planet", zone: "primaryBiosphere", parentId: starId, worldClass: "forge", scouted: true } }
    ]);
    const html = renderSystemEditorPanel(actor, actor.items.get(plId));
    assert.ok(html.includes('data-act="sys-open-generator"'));
    assert.ok(html.includes('data-systool="planet"'));
    assert.ok(html.includes('data-systool="planetoid"'));
    assert.ok(html.includes('data-systool="gasGiant"'));
    assert.ok(html.includes('data-systool="moon"'));
    assert.ok(html.includes('data-systool="warpRift"'));
    assert.ok(html.includes('data-systool="shipGraveyard"'));
    assert.ok(html.includes('data-systool="sysZone"'));
    assert.ok(html.includes('data-act="sys-add-moon"'));
    assert.ok(html.includes('data-body-f="worldClass"'));
    assert.ok(html.includes('data-body-f="shattered"'));
    assert.ok(html.includes('data-act="sys-body-del"'));
  } finally {
    globalThis.game = prevGame;
  }
});
