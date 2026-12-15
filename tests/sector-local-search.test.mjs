import test from "node:test";
import assert from "node:assert/strict";

globalThis.game = {
  user: { isGM: false, id: "player1" },
  settings: { get: () => null },
  actors: { get: () => null, filter: () => [] }
};

const { D } = await import("../module/apps/sector/state-storage.mjs");
const {
  collectLocalObjectEntries,
  localCategoryForBodyType,
  renderArchiveIndex,
  miniRoleSvg
} = await import("../module/apps/sector/archive-index.mjs");

function makeSampleSystems() {
  const mkActor = (id, name, bodies) => ({
    id,
    name,
    type: "starSystem",
    items: bodies
  });
  const sys1Actor = mkActor("sys1", "Мракодол", [
    { id: "star1", type: "celestialBody", name: "Звезда Мракодол", system: { bodyType: "star", scouted: true } },
    { id: "st1", type: "celestialBody", name: "Футфол", system: { bodyType: "station", stationType: "Вольный порт", zone: "primaryBiosphere", scouted: true } },
    { id: "st_secret", type: "celestialBody", name: "Тайная База Инквизиции", system: { bodyType: "station", stationType: "Бункер", zone: "outerReaches", scouted: false } },
    { id: "pl1", type: "celestialBody", name: "Даргонус", system: { bodyType: "planet", worldClass: "hive", zone: "primaryBiosphere", scouted: true } },
    { id: "der1", type: "celestialBody", name: "Остов «Гордость»", system: { bodyType: "derelict", zone: "outerReaches", scouted: true } },
    { id: "gate1", type: "celestialBody", name: "Врата Безмолвия", system: { bodyType: "warpGate", zone: "outerReaches", scouted: true } }
  ]);
  return [
    {
      id: "sys1",
      name: "Мракодол",
      region: "Северная Марка",
      pos: [400, 400],
      discovered: true,
      prot: true,
      starClass: "yellowDwarf",
      actor: sys1Actor
    }
  ];
}

test("collectLocalObjectEntries excludes stars and hides unscouted objects from players", () => {
  const systems = makeSampleSystems();
  const playerObjs = collectLocalObjectEntries(systems, { isGM: false });
  assert.equal(playerObjs.length, 4, "player sees scouted non-star objects only");
  assert.equal(playerObjs.some(o => o.id === "star1"), false, "stars are excluded from local objects");
  assert.equal(playerObjs.some(o => o.id === "st_secret"), false, "unscouted station must NOT leak to players");
  assert.ok(playerObjs.some(o => o.id === "st1" && o.cat === "station" && o.q.includes("вольный порт")));
  assert.ok(playerObjs.some(o => o.id === "der1" && o.cat === "derelict"));
  assert.ok(playerObjs.some(o => o.id === "gate1" && o.cat === "warpGate"));

  const gmObjs = collectLocalObjectEntries(systems, { isGM: true });
  assert.equal(gmObjs.length, 5, "GM sees unscouted objects too");
  const secret = gmObjs.find(o => o.id === "st_secret");
  assert.equal(secret?.gmOnly, true, "unscouted object is marked gmOnly for GM");
});

test("localCategoryForBodyType and miniRoleSvg support all local object types", () => {
  assert.equal(localCategoryForBodyType("station"), "station");
  assert.equal(localCategoryForBodyType("planet"), "planet");
  assert.equal(localCategoryForBodyType("moon"), "planet");
  assert.equal(localCategoryForBodyType("gasGiant"), "planet");
  assert.equal(localCategoryForBodyType("derelict"), "derelict");
  assert.equal(localCategoryForBodyType("warpGate"), "warpGate");
  assert.equal(localCategoryForBodyType("anomaly"), "anomaly");
  assert.equal(localCategoryForBodyType("asteroidBelt"), "anomaly");
  for (const glyph of ["station", "planet", "moon", "gasGiant", "derelict", "warpGate", "asteroid", "anomaly"]) {
    assert.match(miniRoleSvg(glyph), new RegExp(`g-${glyph}`));
  }
});

test("renderArchiveIndex renders objects mode, sector live search, and system-layer local search without leaking GM secrets", () => {
  const systems = makeSampleSystems();
  const ctx = { A: { subsectors: [{ id: "sub1", name: "Северная Марка", color: "#c9a85c" }], zones: [], worlds: [] }, systems };

  // 1. Player on sector map in "objects" mode filtered to stations
  globalThis.game.user.isGM = false;
  D.tab = "map"; D.layer = "sector"; D.edit = false; D.archiveOpen = true;
  D.archiveMode = "objects"; D.archiveObjCat = "station"; D.archiveQ = ""; D.archiveSub = ""; D.archiveRole = "";
  const htmlObj = renderArchiveIndex(ctx);
  assert.ok(htmlObj.includes("Футфол"), "station is shown in objects mode");
  assert.ok(htmlObj.includes('data-pick="body"'), "clicking local object uses data-pick=body");
  assert.ok(htmlObj.includes('data-act="focus-body-sys"'), "includes crosshair to focus parent system");
  assert.equal(htmlObj.includes("Даргонус"), false, "planet filtered out when station chip active");
  assert.equal(htmlObj.includes("Тайная База"), false, "unscouted station never rendered for player");

  // 2. Player on sector map in "all" mode searching "футфол" finds local station immediately
  D.archiveMode = "all"; D.archiveObjCat = ""; D.archiveQ = "футфол";
  const htmlSearch = renderArchiveIndex(ctx);
  assert.ok(htmlSearch.includes("ЛОКАЛЬНЫЕ ОБЪЕКТЫ"), "search-only local group is present");
  assert.ok(htmlSearch.includes("Футфол"), "station matches live sector search");
  assert.equal(htmlSearch.includes("Тайная База"), false, "unscouted station never leaks in sector search");

  // 3. Player inside star system layer sees local objects search panel
  D.layer = "system"; D.sysId = "sys1"; D.archiveQ = ""; D.archiveObjCat = "";
  const htmlSys = renderArchiveIndex(ctx);
  assert.ok(htmlSys.includes("ОБЪЕКТЫ СИСТЕМЫ"), "system layer renders local objects index");
  assert.ok(htmlSys.includes("Футфол") && htmlSys.includes("Даргонус"), "scouted system objects appear");
  assert.equal(htmlSys.includes("Тайная База"), false, "unscouted object hidden inside system layer too");

  // Restore client state
  D.layer = "sector"; D.sysId = null; D.archiveMode = "all"; D.archiveQ = ""; D.archiveObjCat = "";
});
