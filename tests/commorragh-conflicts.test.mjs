import test from "node:test";
import assert from "node:assert/strict";
import {
  sample, blank, place, route, startConflict, advanceConflict, resolveConflict,
  shiftInfluence, changeController, endEvent, projectCampaign, importCampaign,
  dysjunction, advanceDysjunction, repairRift, blockedLinks, isClosed, sealRealm, findPath
} from "../module/apps/sector/webway/commorragh/engine.mjs";
import {
  normalizeDioramaData, projectDioramaView
} from "../module/apps/sector/webway/webway-diorama-data.mjs";

const byId = (rows, key) => rows.find(row => row.id === key);
const persisted = data => importCampaign(JSON.stringify(data));
const target = (data, id) => byId(data.nodes, id);
const passage = (data, id) => byId(data.links, id);
const challenger = "red_grief";

function corridor() {
  const city = blank();
  city.nodes = ["a", "b", "c"].map((id, i) => place(-1, 10 * i, 0, "Рынок", id));
  city.links = [route("a", "b", "skybridge", "ab"), route("b", "c", "chainbridge", "bc")];
  return normalizeDioramaData(city);
}

test("A siege cuts physical traffic at 75, keeps Webway tunnels open and logs the deciding turn", t => {
  const saved = globalThis.game;
  t.after(() => { if (saved) globalThis.game = saved; else delete globalThis.game; });
  const fixedWorld = Object.freeze({ worldTime: 1234 });
  globalThis.game = {
    user: { name: "Распорядитель" }, time: fixedWorld,
    get actors() { throw new Error("Campaign actions must not even consult actors."); }
  };
  const d = sample();
  const e = startConflict(d, "harbour", { kind: "siege", attackerId: challenger, reason: "Первый знак" });
  assert.equal(e.progress, 50);
  assert.equal(target(d, "harbour").attackerId, challenger);
  assert.equal(passage(d, "crown-harbour").siege, true);
  assert.equal(isClosed(d, passage(d, "crown-harbour")), false);
  advanceConflict(d, e.id, { attack: 29, defense: 5, reason: "Выход на рубеж" });
  assert.equal(e.progress, 74);
  assert.ok(!blockedLinks(d).has("crown-harbour"));
  advanceConflict(d, e.id, { attack: 2, defense: 1 });
  assert.equal(target(d, "harbour").conflictProgress, 75);
  assert.ok(blockedLinks(d).has("crown-harbour"));
  assert.equal(findPath(d, "crown", "harbour", { player: true }), null);
  assert.deepEqual(findPath(d, "shadow", "harbour").edges, ["shadow-harbour"]);
  const restored = persisted(d);
  assert.deepEqual(restored, d);
  const final = advanceConflict(restored, e.id, { attack: 27, defense: 2, reason: "Врата пали" });
  assert.equal(final.active, false);
  assert.equal(final.turn, 3);
  assert.deepEqual(final.turns.map(r => [r.author, r.delta, r.worldTime]),
    [["Распорядитель", 24, 1234], ["Распорядитель", 1, 1234], ["Распорядитель", 25, 1234]]);
  assert.equal(final.outcome, "attacker");
  assert.equal(final.afterFactionId, challenger);
  assert.equal(final.resolutionReason, "Врата пали");
  assert.equal(target(restored, "harbour").factionId, challenger);
  assert.equal(target(restored, "harbour").influence, 100);
  assert.equal(target(restored, "harbour").origin, 8);
  assert.equal(target(restored, "harbour").siege, false);
  assert.equal(passage(restored, "crown-harbour").siege, false);
  assert.deepEqual(persisted(restored), restored);
  assert.throws(() => advanceConflict(restored, e.id));
});

test("An uprising changes routing costs, persists through reload and can be put down by the garrison", () => {
  const d = corridor();
  const previous = findPath(d, "a", "c");
  const event = startConflict(d, "b", { kind: "uprising", attackerId: "iron_thorn" });
  assert.equal(target(d, "b").uprising, true);
  assert.equal(target(d, "a").uprising, false);
  const current = findPath(d, "a", "c", { player: true });
  assert.equal(current.danger - previous.danger, 6);
  assert.equal(current.exposure - previous.exposure, 4);
  advanceConflict(d, event.id, { attack: 13, defense: 13 });
  assert.equal(event.turn, 1);
  const loaded = persisted(d);
  const final = advanceConflict(loaded, event.id, { attack: 13, defense: 99 });
  assert.equal(final.outcome, "defender");
  assert.equal(final.progress, 0);
  assert.equal(target(loaded, "b").factionId, "black_heart");
  assert.equal(target(loaded, "b").claimantId, "");
  assert.deepEqual(findPath(loaded, "a", "c"), previous);
  assert.deepEqual(persisted(loaded), loaded);
});

test("Truce restores prewar political state and rejects competing mutations without changing the map", () => {
  const d = sample();
  shiftInfluence(d, "harbour", "iron_thorn", 22);
  const before = structuredClone(target(d, "harbour"));
  const e = startConflict(d, "harbour", { attackerId: challenger });
  const during = structuredClone(d);
  assert.throws(() => startConflict(d, "harbour", { kind: "uprising", attackerId: "dying_sun" }));
  assert.throws(() => shiftInfluence(d, "harbour", "iron_thorn"));
  assert.throws(() => changeController(d, "harbour", "iron_thorn"));
  assert.throws(() => advanceConflict(d, e.id, { attack: 101 }));
  assert.throws(() => advanceConflict(d, e.id, { defense: -1 }));
  assert.throws(() => resolveConflict(d, e.id, "invalid"));
  assert.throws(() => startConflict(d, "seal", { attackerId: challenger }));
  assert.throws(() => startConflict(d, "loop", { attackerId: challenger }));
  assert.deepEqual(d, during);
  resolveConflict(d, e.id, "truce", "Переговоры");
  assert.deepEqual(target(d, "harbour"), before);
  assert.equal(e.resolutionReason, "Переговоры");
  assert.equal(endEvent(d, e.id), false);
  const next = startConflict(d, "harbour", { attackerId: "obsidian_rose" });
  assert.equal(endEvent(d, next.id), true);
  assert.equal(next.outcome, "truce");
  assert.deepEqual(target(d, "harbour"), before);
});

test("Two concurrent ruptures and an unrelated border seal keep separate repair state", () => {
  const d = corridor();
  target(d, "a").realm = "Верфи";
  passage(d, "ab").type = "webway";
  const seal = sealRealm(d, "Верфи");
  const s = dysjunction(d, { seed: "Фронт", count: 2 });
  const other = dysjunction(d, { seed: "Второй", count: 2 });
  assert.equal(target(d, "b").damage, 80);
  assert.equal(passage(d, "bc").damage, 100);
  assert.ok(projectDioramaView(d, { isGM: false }).nodes.every(n => n.rift));
  repairRift(d, s.id, "bc");
  assert.equal(passage(d, "bc").damage, 55);
  assert.equal(target(d, "b").damage, 60);
  assert.equal(target(d, "c").damage, 20);
  assert.ok(isClosed(d, passage(d, "bc")));
  assert.throws(() => repairRift(d, s.id, "bc"));
  assert.throws(() => advanceDysjunction(d, s.id));
  assert.deepEqual(persisted(d), d);
  assert.equal(endEvent(d, other.id), true);
  assert.ok(!isClosed(d, passage(d, "bc")));
  assert.ok(!target(d, "c").rift);
  assert.equal(target(d, "b").damage, 20);
  assert.equal(findPath(d, "c", "b").danger, 3);
  assert.equal(repairRift(d, s.id, "ab").active, false);
  assert.equal(s.repairs.length, 2);
  assert.equal(target(d, "b").damage, 0);
  assert.equal(findPath(d, "c", "b").danger, 2);
  assert.ok(isClosed(d, passage(d, "ab")));
  endEvent(d, seal.id);
  assert.equal(blockedLinks(d).size, 0);
  assert.deepEqual(persisted(d), d);
});

test("A front advance and physical blockade never overwrite manual restrictions or one another", () => {
  const d = corridor();
  passage(d, "ab").closed = true;
  const s = dysjunction(d, { seed: "Пепел", count: 1 });
  advanceDysjunction(d, s.id);
  assert.ok(d.links.every(l => l.rift));
  const siege = startConflict(d, "b", { kind: "siege", attackerId: "flayed_skull" });
  const revolt = startConflict(d, "c", { kind: "uprising", attackerId: "red_grief" });
  advanceConflict(d, siege.id, { attack: 27 });
  assert.ok(passage(d, "bc").siege && passage(d, "bc").uprising);
  endEvent(d, s.id);
  assert.ok(isClosed(d, passage(d, "bc")));
  assert.ok(!passage(d, "bc").rift);
  resolveConflict(d, siege.id, "defender");
  assert.ok(!isClosed(d, passage(d, "bc")));
  assert.ok(isClosed(d, passage(d, "ab")));
  assert.ok(passage(d, "bc").uprising);
  resolveConflict(d, revolt.id, "attacker");
  assert.equal(target(d, "c").factionId, "red_grief");
  assert.deepEqual(persisted(d), d);
});

test("A secret route or hidden faction fight cannot telegraph events through a visible neighbour", () => {
  const d = corridor();
  const c = target(d, "c");
  Object.assign(c, { gmOnly: true, knownTo: ["A", "B"], realm: "Секретное место" });
  Object.assign(passage(d, "bc"), { hidden: true, knownTo: ["A"], type: "webway" });
  const e = startConflict(d, "c", { attackerId: "iron_thorn", reason: "Тайный заговор" });
  advanceConflict(d, e.id, { attack: 12, reason: "Тайный ход" });
  dysjunction(d, { realm: c.realm, count: 1, reason: "Тайное происшествие" });
  const pub = projectCampaign(d);
  assert.equal(pub.nodes.length, 2);
  assert.equal(target(pub, "b").damage, 0);
  assert.equal(target(pub, "b").rift, false);
  assert.doesNotMatch(JSON.stringify(pub), /Секретное|Тайн|iron_thorn/);
  const a = projectCampaign(d, { userId: "A" }), b = projectCampaign(d, { userId: "B" });
  assert.equal(target(a, "c").conflictProgress, 62);
  assert.equal(target(a, "b").damage, 20);
  assert.equal(target(b, "c").damage, 0);
  assert.equal(target(b, "c").siege, true);
  assert.equal(passage(a, "bc").rift, true);
  assert.equal(passage(b, "bc"), undefined);
  assert.doesNotMatch(JSON.stringify(a), /Тайн|knownTo|reason|turns|events/);
  assert.deepEqual(projectCampaign(normalizeDioramaData(a)), a);
  assert.deepEqual(projectCampaign(normalizeDioramaData(pub)), pub);
  assert.deepEqual(persisted(d), d);
});

test("Interior scene slots use stable identifiers and clamped arrivals and are never projected to players", () => {
  const p = sample();
  p.nodes[0].interiors = Array.from({ length: 14 }, (_, i) => ({
    id: i > 0 ? "duplicate" : "stable", name: "Закрытая палуба", sceneId: "roomPrivate",
    arrivalX: i ? 422.4 : -42, arrivalY: 3_000_000
  }));
  const d = persisted(p);
  const rooms = d.nodes[0].interiors;
  assert.equal(rooms.length, 12);
  assert.equal(new Set(rooms.map(r => r.id)).size, 12);
  assert.equal(rooms[0].id, "stable");
  assert.deepEqual(rooms[0], { id: "stable", name: "Закрытая палуба", sceneId: "roomPrivate", arrivalX: 0, arrivalY: 1000000 });
  assert.equal(rooms[1].arrivalX, 422);
  assert.deepEqual(persisted(d), d);
  assert.doesNotMatch(JSON.stringify(projectCampaign(d, { userId: "A" })), /interiors|arrivalX|arrivalY|roomPrivate|Закрытая палуба/);
});
