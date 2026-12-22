import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMORRAGH_DATA, normalizeDioramaData, projectDioramaView
} from "../module/apps/sector/webway/webway-diorama-data.mjs";
import {
  core, origins, place, route, blank, sample, race, importCampaign, generateCampaign, addDistrict,
  sealRealm, endEvent, isClosed, blockedLinks, dysjunction, advanceDysjunction, projectCampaign,
  components, findPath, changeController, shiftInfluence, influenceTable, renameRealm
} from "../module/apps/sector/webway/commorragh/engine.mjs";

test("Existing DBC city keeps all geometry, hand placements and model overrides", () => {
  const legacy = structuredClone(COMMORRAGH_DATA);
  for (const n of legacy.nodes) { delete n.origin; delete n.realm; }
  Object.assign(legacy.nodes[0], { glbFile: "weapon.glb", glbScale: 14.3, glbYOff: -2.4 });
  const city = normalizeDioramaData(legacy);
  assert.equal(city.nodes.length, 34);
  assert.equal(city.links.length, 36);
  assert.equal(city.campaign.version, 1);
  assert.equal(city.nodes[0].glbFile, "weapon.glb");
  assert.equal(city.nodes[0].glbScale, 14.3);
  assert.equal(city.nodes[0].glbYOff, -2.4);
  assert.ok(city.nodes.every(n => n.realm === core && n.origin === -1));
  assert.deepEqual(normalizeDioramaData(city), city);
  assert.deepEqual(city.links.map(l => l.type), legacy.links.map(l => l.type));
  assert.deepEqual(components(city).map(group => group.length), [31]);
  assert.equal(Object.hasOwn(legacy, "campaign"), false);
  assert.equal(Object.hasOwn(normalizeDioramaData({ id: "nexus" }), "campaign"), false);
});

test("Realm rename keeps the border, active rupture and historic names through reload and name reuse", () => {
  const p = sample();
  const old = "Пандаймон", next = "Трон Шипа";
  const target = p.nodes.find(n => n.realm === old);
  const realmId = target.realmId;
  assert.ok(realmId);
  const first = sealRealm(p, old);
  const storm = dysjunction(p, { realm: old, seed: "порт", count: 1 });
  assert.equal(renameRealm(p, old, next), realmId);
  assert.equal(target.realm, next);
  assert.equal(target.realmId, realmId);
  assert.equal(first.realm, old);
  assert.equal(first.realmId, realmId);
  assert.equal(p.campaign.events.at(-1).kind, "rename");
  assert.throws(() => renameRealm(p, next, core));
  assert.throws(() => renameRealm(p, next, "  "));
  const copy = importCampaign(JSON.stringify(p));
  assert.deepEqual(copy, p);
  assert.equal(advanceDysjunction(copy, storm.id, 1).linkIds.length, 2);
  endEvent(copy, storm.id);
  assert.equal(findPath(copy, "forge", "loop"), null);
  const [unrelated] = addDistrict(copy, { realm: old, count: 1, anchorId: "loop" });
  assert.notEqual(unrelated.realmId, realmId);
  assert.equal(findPath(copy, unrelated.id, "loop").edges.length, 1);
  assert.equal(endEvent(copy, first.id), true);
  assert.equal(findPath(copy, "forge", "loop").edges.length, 1);
});

test("Name-only saved maps upgrade without leaking private realm names or arrival points", () => {
  const legacy = race();
  const seal = sealRealm(legacy, "Осколок Корлуп");
  delete seal.realmId;
  delete legacy.campaign.realms;
  for (const n of legacy.nodes) delete n.realmId;
  Object.assign(legacy.nodes[1], { arrivalX: -45, arrivalY: 1234567.9 });
  const p = normalizeDioramaData(legacy);
  assert.equal(p.nodes[1].arrivalX, 0);
  assert.equal(p.nodes[1].arrivalY, 1000000);
  const key = renameRealm(p, "Осколок Корлуп", "Арка");
  assert.equal(key, p.campaign.events[0].realmId);
  assert.equal(p.nodes.filter(n => n.realmId === key && n.realm === "Арка").length, 2);
  assert.equal(findPath(p, "origin-2", "exit"), null);
  assert.doesNotMatch(JSON.stringify(projectCampaign(p)), /Запечатанный подъярус|Осколок Корлуп|realmId|arrivalX|arrivalY|realms/);
  assert.deepEqual(normalizeDioramaData(p), p);
});

test("Costs, optional world deadlines and manual seals apply to players as well as GM", () => {
  const p = blank();
  p.nodes = ["a","b","c"].map(id => place(-1, 0, 0, core, id));
  p.links = [
    { ...route("a", "c"), fee: 30, bribe: 8, expiresAt: 240 },
    { ...route("a", "b"), fee: 5, bribe: 7, expiresAt: 120 },
    { ...route("b", "c"), fee: 2, bribe: 3 }
  ];
  const saved = importCampaign(p);
  for (const player of [false, true]) {
    const cheap = { player, mode: "cheap", worldTime: 119 };
    const path = findPath(saved, "a", "c", cheap);
    assert.deepEqual(path.ids, ["a", "b", "c"]);
    assert.deepEqual([path.expense, path.fee, path.bribe, path.cost], [17, 7, 10, 17]);
    assert.equal(findPath(saved, "a", "c", { ...cheap, mode: "short" }).expense, 38);
    assert.equal(findPath(saved, "a", "c", { ...cheap, worldTime: 120 }).expense, 38);
    assert.equal(findPath(saved, "a", "c", { ...cheap, worldTime: 240 }), null);
    assert.equal(findPath(saved, "c", "b", { ...cheap, worldTime: 240 }).expense, 5);
  }
  assert.equal(saved.links[0].closed, false);
  assert.equal(isClosed(saved, saved.links[0], 240), true);
  assert.equal(isClosed(saved, saved.links[0], 239), false);
  assert.equal(components(saved, 240).length, 2);
  saved.links[0].closed = true;
  assert.equal(findPath(saved, "a", "c", { worldTime: 130 }), null);
});

test("Campaign records stay attached by ID when invalid rows are skipped", () => {
  const p = sample();
  p.nodes.unshift(null);
  p.links.unshift({ fromId: "absent", toId: "also-absent", id: "lost", hidden: true });
  const native = normalizeDioramaData(p);
  assert.equal(native.nodes[0].notes, p.nodes[1].notes);
  assert.equal(native.links[0].hidden, false);
  assert.equal(native.links.at(-1).hidden, true);
});

test("Foundry receives both standalone campaign files with the same IDs and stories", () => {
  for (const p of [sample(), race()]) {
    const rows = p.nodes.map(({ claimantId, influence, garrison, sceneId, webwayId, systemId, knownTo, ...n }) => n);
    const links = p.links.map(({ access, danger, exposure, transport, knownTo, ...l }) => l);
    const legacy = { format: "dbc-atlas-1", title: p.title, nodes: rows, links };
    assert.deepEqual(importCampaign(JSON.stringify(legacy)), p);
    assert.deepEqual(importCampaign(JSON.stringify(p)), p);
    assert.deepEqual(normalizeDioramaData(p), p);
  }
  const p = race();
  assert.equal(p.nodes.length, 21);
  assert.equal(p.links.length, 32);
  assert.equal(new Set(p.nodes.filter(n => n.origin >= 0).map(n => n.origin)).size, origins.length);
  assert.equal(origins.length, 18);
  assert.equal(place(9).realm, "Порт Таварр");
  assert.equal(place(14).stratum, "low");
  assert.deepEqual(findPath(p, "origin-2", "exit").ids, ["origin-2", "hollow", "blade", "exit"]);
  assert.deepEqual(findPath(p, "exit", "hollow").ids, ["exit", "origin-5", "origin-1", "origin-2", "hollow"]);
});

test("Import rejects duplicate, dangling, invalid and impossible physical crossings before replacement", () => {
  const invalid = [
    p => p.nodes.push(p.nodes[0]),
    p => p.links.push(route("missing", "harbour")),
    p => p.links.push(route("shadow", "harbour", "skybridge")),
    p => p.nodes[0].x = Infinity,
    p => p.links[0].oneway = "false",
    p => p.nodes[0].origin = -8,
    p => p.campaign.version = 100
  ];
  for (const mutate of invalid) {
    const p = sample();
    mutate(p);
    assert.throws(() => importCampaign(p));
  }
});

test("Specific GM, generic player and per-reader projections do not carry the private journal", () => {
  const p = sample();
  const harbour = p.nodes.find(n => n.id === "harbour");
  Object.assign(harbour, { sceneId: "roomHidden", systemId: "systemHidden", webwayId: "gateHidden" });
  p.campaign.ref = "refHidden";
  p.campaign.rev = "revHidden";
  const l = p.links.find(l => l.id === "shadow-harbour");
  l.knownTo = ["readerA"];
  p.links.find(l => l.id === "river-seal").knownTo = ["readerA"];
  p.nodes.find(n => n.id === "seal").knownTo = ["readerB"];
  const event = sealRealm(p, "Пандаймон", "reasonHidden");
  const map = projectDioramaView(p, { isGM: false });
  assert.equal(map.nodes.length, 11);
  assert.equal(map.links.length, 14);
  assert.equal(map.links.find(l => l.id === "loop-forge").closed, true);
  assert.doesNotMatch(JSON.stringify(map), /readerA|readerB|Hidden|Зеркало|Врата Кхейна|Свидетель|knownTo|notes/);
  assert.equal(map.campaign, undefined);
  const river = map.nodes.find(n => n.id === "river");
  assert.equal(river.origin, undefined);
  assert.equal(river.modelVariant, "river");
  assert.equal(projectCampaign(normalizeDioramaData(map)).nodes.find(n => n.id === "river").modelVariant, "river");
  assert.equal(projectDioramaView(p, { asPlayer: true }).links.length, 14);
  assert.equal(projectDioramaView(p, { isGM: true }), p);
  assert.equal(findPath(p, "shadow", "harbour", { player: true }).edges.length, 2);
  assert.equal(findPath(p, "shadow", "harbour", { player: true, userId: "readerA" }).edges.length, 1);
  const a = projectCampaign(p, { userId: "readerA" }), b = projectCampaign(p, { userId: "readerB" });
  assert.ok(!a.links.some(l => l.id === "river-seal"));
  assert.ok(b.nodes.some(n => n.id === "seal"));
  assert.ok(!b.links.some(l => l.id === "river-seal" || l.id === "shadow-harbour"));
  assert.deepEqual(projectCampaign(a), a);
  const copy = normalizeDioramaData(p);
  copy.campaign.events[0].linkIds.pop();
  copy.links.at(-1).knownTo.length = 0;
  assert.equal(event.linkIds.length, 2);
  assert.deepEqual(l.knownTo, ["readerA"]);
  assert.deepEqual(importCampaign(p), p);
});

test("Dysjunctions, border seals and manual lock marks are independent and survive reloading", () => {
  const p = sample();
  const border = sealRealm(p, "Пандаймон");
  const storm = dysjunction(p, { seed: "wound", realm: "Пандаймон", count: 2 });
  const storm2 = dysjunction(p, { seed: "wound", realm: "Пандаймон", count: 2 });
  assert.deepEqual(storm2.linkIds, storm.linkIds);
  assert.equal(components(p).length, 2);
  const copy = importCampaign(JSON.stringify(p));
  const open = copy.links.find(l => l.id === "loop-forge");
  const closed = copy.links.find(l => l.id === "forge-gilt");
  assert.equal(open.closed, false);
  assert.equal(isClosed(copy, open), true);
  assert.equal(endEvent(copy, storm.id), true);
  assert.equal(endEvent(copy, storm.id), false);
  assert.equal(endEvent(copy, border.id), true);
  assert.equal(isClosed(copy, open), true);
  assert.equal(endEvent(copy, storm2.id), true);
  assert.equal(isClosed(copy, open), false);
  assert.equal(isClosed(copy, closed), true);
  assert.deepEqual(importCampaign(copy), copy);
});

test("A temporary seal covers later border crossings and keeps interior routes open", () => {
  const p = sample();
  const event = sealRealm(p, "Пандаймон");
  const newSite = place(-1, 21, 12, "Пандаймон", "inner");
  const crossing = route("inner", "harbour"), road = route("inner", "forge", "skybridge");
  p.nodes.push(newSite);
  p.links.push(crossing, road);
  assert.equal(isClosed(p, crossing), true);
  assert.equal(isClosed(p, road), false);
  assert.deepEqual(findPath(p, "inner", "forge").edges, [road.id]);
  assert.equal(findPath(p, "inner", "harbour"), null);
  endEvent(p, event.id);
  assert.deepEqual(findPath(p, "inner", "harbour").edges, [crossing.id]);
});

test("A rupture advances only along adjacent crossings and remembers successive fronts", () => {
  const p = sample();
  const event = dysjunction(p, { seed: "Луч", count: 1 });
  const first = p.links.find(l => l.id === event.linkIds[0]);
  advanceDysjunction(p, event.id);
  const second = p.links.find(l => l.id === event.linkIds[1]);
  assert.ok([first.fromId, first.toId].some(id => id === second.fromId || id === second.toId));
  assert.equal(event.advances.length, 1);
  assert.deepEqual(importCampaign(p), p);
  assert.equal(endEvent(p, event.id), true);
  assert.throws(() => advanceDysjunction(p, event.id));
  assert.equal(blockedLinks(p).size, 0);
});

test("Route modes compare the actual directed passages and require the right transport and permit", () => {
  const p = blank();
  p.nodes = ["a", "b", "c", "d"].map(id => ({ ...place(-1, 0, 0, core, id), threatLevel: 1 }));
  const edge = (from, to, suffix, danger, exposure, extra = {}) => ({
    ...route(from, to, "webway", suffix), danger, exposure, oneway: true, ...extra
  });
  p.links = [
    edge("a", "d", "direct", 5, 5),
    edge("a", "b", "bad", 5, 5), edge("a", "b", "quiet", 2, 0), edge("b", "d", "low", 1, 1),
    edge("a", "c", "guard", 0, 4), edge("c", "d", "high", 0, 1),
    edge("a", "d", "shuttle", 0, 0, { transport: "air", access: "Орден" })
  ];
  assert.deepEqual(findPath(p, "a", "d").edges, ["direct"]);
  assert.deepEqual(findPath(p, "a", "d", { mode: "safe" }).edges, ["guard", "high"]);
  assert.deepEqual(findPath(p, "a", "d", { mode: "stealth" }).edges, ["quiet", "low"]);
  assert.deepEqual(findPath(p, "a", "d", { mode: "safe", access: "Орден" }).edges, ["guard", "high"]);
  assert.deepEqual(findPath(p, "a", "d", { mode: "safe", transport: "air" }).edges, ["guard", "high"]);
  const opts = { mode: "safe", transport: "air", access: "Докеры, орден" };
  assert.deepEqual(findPath(p, "a", "d", opts).edges, ["shuttle"]);
  assert.equal(findPath(p, "d", "a"), null);
  assert.equal(findPath(p, "missing", "d"), null);
  assert.equal(findPath(p, "a", "a").cost, 0);
});

test("Control changes preserve biography and record both factions, time and author", () => {
  const p = sample();
  const n = p.nodes[0], original = n.origin;
  const before = n.factionId;
  shiftInfluence(p, n.id, "red_grief", 65);
  assert.equal(n.influence, 35);
  assert.equal(n.factionId, before);
  const table = influenceTable(p);
  assert.ok(table.find(f => f.factionId === "red_grief").contested > 0);
  const event = shiftInfluence(p, n.id, "red_grief", 35);
  assert.equal(event.kind, "control");
  assert.equal(event.afterFactionId, n.factionId);
  assert.equal(event.beforeFactionId, before);
  assert.equal(n.factionId, "red_grief");
  assert.equal(n.origin, original);
  assert.ok(event.author && event.at > 0);
  changeController(p, n.id, "iron_thorn", "Договор");
  assert.equal(p.campaign.events.at(-1).reason, "Договор");
  assert.throws(() => changeController(p, "seal", "red_grief"));
  assert.deepEqual(importCampaign(p), p);
});

test("World generation reproduces a seed, keeps hand placements and respects realm boundaries", () => {
  const p = generateCampaign({ seed: "Шип", count: 24 });
  assert.deepEqual(p, generateCampaign({ seed: "Шип", count: 24 }));
  assert.notDeepEqual(p, generateCampaign({ seed: "Шов", count: 24 }));
  assert.equal(p.nodes.length, 24);
  assert.ok(new Set(p.nodes.map(n => n.realm)).size >= 2);
  assert.equal(components(p).length, 1);
  const prior = structuredClone(p);
  const nodes = addDistrict(p, { seed: "Кармин", count: 5, anchorId: p.nodes[0].id, realm: "Старые мосты" });
  assert.equal(nodes.length, 5);
  assert.deepEqual(p.nodes.slice(0, 24), prior.nodes);
  assert.deepEqual(p.links.slice(0, prior.links.length), prior.links);
  assert.deepEqual(importCampaign(p), p);
  assert.equal(new Set(p.links.map(l => l.id)).size, p.links.length);
  assert.equal(blockedLinks(p).size, 0);
  assert.throws(() => addDistrict(p, { count: 200 }));
  assert.equal(p.nodes.length, 29);
});

test("Fresh city maps known satellite realms without reinterpreting previously saved cities", () => {
  const d = normalizeDioramaData(COMMORRAGH_DATA);
  const byId = new Map(d.nodes.map(n => [n.id, n]));
  assert.equal(byId.get("aelindrach-shadow").origin, 17);
  assert.equal(byId.get("iron-thorn-pandaimon").realm, "Пандаймон");
  assert.equal(byId.get("khaides-sky-track").origin, 10);
  assert.ok(d.links.every(l => l.type === "webway" || byId.get(l.fromId).realm === byId.get(l.toId).realm));
  assert.deepEqual(normalizeDioramaData(d), d);
});
