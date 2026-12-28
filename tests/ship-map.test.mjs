import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  SHIP_MAP_HULLS,
  defaultShipMap,
  normalizeShipMap,
  resolveShipMapImage,
  isStationHull,
  inferDeckTier,
  computeShipTransit,
  resolvePartySpeedProfile,
  autoPlaceShipNodes,
  inferShipLengthFromActor,
  formatTransitMinutes,
  formatTierDelta
} from "../module/constants/ship-map.mjs";

test("normalizeShipMap preserves defaults, clamps coordinates, and deduplicates scenes across nodes", () => {
  const sm = normalizeShipMap({
    hullPreset: "tyrant-nl",
    lengthKm: 5.1,
    nodes: [
      { id: "n1", name: "Мостик", x: -5, y: 120, sceneIds: ["s1", "s2", "s1"] },
      { id: "n1", name: "Дубль", x: 60, y: 40, sceneIds: ["s2", "s3"] },
      { id: "empty", name: "Пустой", x: 10, y: 10, sceneIds: [] }
    ]
  });
  assert.equal(sm.hullPreset, "tyrant-nl");
  assert.equal(sm.nodes.length, 2);
  assert.equal(sm.nodes[0].x, 2);
  assert.equal(sm.nodes[0].y, 96);
  assert.deepEqual(sm.nodes[0].sceneIds, ["s1", "s2"]);
  assert.equal(sm.nodes[1].id, "n1_2");
  assert.deepEqual(sm.nodes[1].sceneIds, ["s3"]);
});

test("resolveShipMapImage supports presets, schematic, and custom path; every preset asset exists on disk", () => {
  assert.match(resolveShipMapImage({ hullPreset: "tyrant-nl" }), /tyrant-nl\.webp$/);
  assert.match(resolveShipMapImage({ hullPreset: "twilight-hook-station" }), /twilight-hook-station\.webp$/);
  assert.equal(isStationHull("twilight-hook-station"), true);
  assert.equal(isStationHull("tyrant-nl"), false);
  assert.equal(resolveShipMapImage({ hullPreset: "schematic" }), "");
  assert.equal(resolveShipMapImage({ hullPreset: "custom", customImg: "ships/my.png" }), "ships/my.png");
  assert.ok(SHIP_MAP_HULLS.length >= 9);
  for (const h of SHIP_MAP_HULLS) {
    if (!h.img) continue;
    const rel = h.img.replace(/^systems\/warhammer-dbc\//, "");
    assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), `Missing hull asset on disk: ${rel}`);
  }
  for (const pin of ["pin-single.webp", "pin-hub.webp", "pin-current.webp", "pin-locked.webp"]) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "assets/ships/pins", pin)), `Missing pin asset on disk: ${pin}`);
  }
});

test("computeShipTransit calculates local hub transit, deck-tier lift penalties, and alert multipliers", () => {
  const subgroups = [
    { id: "up", name: "Верхние Палубы", sceneIds: ["s_bridge", "s_plan"] },
    { id: "mid", name: "Средние Палубы", sceneIds: ["s_warp"] },
    { id: "low", name: "Нижние Палубы", sceneIds: ["s_shrine"] }
  ];
  const sm = {
    ...defaultShipMap(),
    lengthKm: 5.1,
    heightKm: 0.85,
    corridorFactor: 1.25,
    nodes: [
      { id: "n_b", name: "Цитадель", deckSubId: "up", x: 70, y: 26, sceneIds: ["s_bridge", "s_plan"] },
      { id: "n_w", name: "Варп-Реактор", deckSubId: "mid", x: 85, y: 50, sceneIds: ["s_warp"] },
      { id: "n_s", name: "Храм", deckSubId: "low", x: 20, y: 74, sceneIds: ["s_shrine"] }
    ]
  };

  assert.equal(computeShipTransit(sm, subgroups, "s_bridge", "s_bridge"), null);

  // Same sector hub
  const same = computeShipTransit(sm, subgroups, "s_bridge", "s_plan");
  assert.equal(same.sameSector, true);
  assert.equal(same.minutes, 2);

  // Cross-ship normal vs alert vs emergency
  const norm = computeShipTransit(sm, subgroups, "s_bridge", "s_shrine", { speed: "walk", alert: "normal" });
  const alert = computeShipTransit(sm, subgroups, "s_bridge", "s_shrine", { speed: "walk", alert: "alert" });
  const run = computeShipTransit(sm, subgroups, "s_bridge", "s_shrine", { speed: "run", alert: "normal" });
  const transitNorm = computeShipTransit(sm, subgroups, "s_bridge", "s_shrine", { speed: "transit", alert: "normal" });
  const transitEmerg = computeShipTransit(sm, subgroups, "s_bridge", "s_shrine", { speed: "transit", alert: "emergency" });

  assert.equal(norm.sameSector, false);
  assert.equal(norm.tierDelta, 2);
  assert.ok(norm.distKm > 3.0);
  assert.ok(alert.minutes > norm.minutes);
  assert.ok(run.minutes < norm.minutes);
  assert.ok(transitNorm.minutes < norm.minutes);
  assert.equal(transitEmerg.transitDisabled, true);
  assert.ok(transitEmerg.minutes > alert.minutes);
});

test("resolvePartySpeedProfile limits mixed Astartes + Human squad to slowest member on foot, equal speed on maglev", () => {
  const astartes = { name: "Кесарион", actor: { name: "Кесарион", system: { race: "Астартес", movement: { half: 6 } } } };
  const human = { name: "Мирена", actor: { name: "Мирена", system: { race: "Человек", movement: { half: 3 } } } };

  const soloAstartes = resolvePartySpeedProfile([astartes], "walk");
  assert.ok(soloAstartes.kmh >= 7.0);
  assert.equal(soloAstartes.mixedParty, false);

  const mixedWalk = resolvePartySpeedProfile([astartes, human], "walk");
  assert.equal(mixedWalk.mixedParty, true);
  assert.equal(mixedWalk.slowestName, "Мирена");
  assert.ok(mixedWalk.kmh < 4.5);
  assert.match(mixedWalk.detail, /по Мирена/);

  const mixedTransit = resolvePartySpeedProfile([astartes, human], "transit");
  assert.equal(mixedTransit.kmh, 26);
  assert.equal(mixedTransit.mixedParty, false);
});

test("autoPlaceShipNodes groups related rooms into Sector Hubs and skips exterior views", () => {
  const group = {
    sceneIds: ["ext", "br", "pl", "cap", "k1", "k2", "med1", "med2", "warp", "misc"],
    subgroups: [
      { id: "u", name: "Верхние Палубы", sceneIds: ["br", "pl", "cap"] },
      { id: "m", name: "Средние Палубы", sceneIds: ["k1", "k2", "med1", "med2", "warp", "misc"] }
    ],
    shipMap: defaultShipMap()
  };
  const scenes = new Map([
    ["ext",  { id: "ext",  name: "Первый Полумрак вид" }],
    ["br",   { id: "br",   name: "Мостик Первого Полумрака" }],
    ["pl",   { id: "pl",   name: "Зал Стратегического Планирования" }],
    ["cap",  { id: "cap",  name: "Каюта Капитана" }],
    ["k1",   { id: "k1",   name: "Каюта Кесариона" }],
    ["k2",   { id: "k2",   name: "Каюта Драйзена" }],
    ["med1", { id: "med1", name: "Апотекарион Астартес" }],
    ["med2", { id: "med2", name: "Медикарий для смертных" }],
    ["warp", { id: "warp", name: "Варп-Реактор" }],
    ["misc", { id: "misc", name: "Тайный архив" }]
  ]);
  const { nodes, placedCount } = autoPlaceShipNodes(group, scenes);
  assert.equal(placedCount, 9);
  assert.ok(!nodes.some(n => n.sceneIds.includes("ext")));
  const bridgeHub = nodes.find(n => n.sceneIds.includes("br"));
  assert.deepEqual(bridgeHub.sceneIds.sort(), ["br", "cap", "pl"]);
  const cellsHub = nodes.find(n => n.sceneIds.includes("k1"));
  assert.deepEqual(cellsHub.sceneIds.sort(), ["k1", "k2"]);
  const medHub = nodes.find(n => n.sceneIds.includes("med1"));
  assert.deepEqual(medHub.sceneIds.sort(), ["med1", "med2"]);
  const warpNode = nodes.find(n => n.sceneIds.includes("warp"));
  assert.equal(warpNode.name, "Варп-Реактор");
});

test("inferDeckTier, inferShipLengthFromActor, and formatters behave consistently", () => {
  assert.equal(inferDeckTier("Верхние Палубы", 2), 0);
  assert.equal(inferDeckTier("Средние Палубы", 0), 1);
  assert.equal(inferDeckTier("Нижние Палубы", 0), 2);
  assert.equal(inferDeckTier("Причалы и Торговый Ярус", 3), 0);
  assert.equal(inferDeckTier("Владения Трёх Клейм", 0), 1);
  assert.equal(inferDeckTier("Службы, Услуги и Подворотни", 0), 2);
  assert.equal(inferDeckTier("Техно-Ярус и Запретные Мастерские", 0), 3);
  assert.equal(formatTransitMinutes(14), "~14 мин");
  assert.equal(formatTransitMinutes(75), "~1 ч 15 мин");
  assert.equal(formatTierDelta(0), "та же палуба");
  assert.equal(formatTierDelta(-1), "1 ярус вверх");
  assert.equal(formatTierDelta(2), "2 яруса вниз");
  const tyrant = inferShipLengthFromActor({
    name: "Первый Полумрак",
    items: [{ type: "component", name: "Тиран", system: { kind: "hull", stored: false } }]
  });
  assert.equal(tyrant.lengthKm, 5.1);
  assert.equal(tyrant.hullPreset, "tyrant-nl");
});
