import test from "node:test";
import assert from "node:assert/strict";
import { voidJournalSources, voidRollSources } from "../module/seed/libraries/void-edition.mjs";
import { VOID_ROLLS } from "../module/seed/libraries/void-rules-data.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { NAVIGATOR_POWER_LIBRARY } from "../module/constants/navigator-powers.mjs";
import { PSYCHIC_POWERS_LIBRARY } from "../module/constants/psychic-powers-library.mjs";
import { RITUAL_PRESETS } from "../module/constants/ritual-presets.mjs";
import { RITUAL_TYPES_MAP } from "../module/constants/rituals.mjs";
import { SHIP_COMPONENTS, SHIP_EQUIPMENT } from "../module/constants/ship-components.mjs";
import { VOID_NOVA_SHELLS, VOID_TORPEDO_WARHEADS } from "../module/constants/void-warheads.mjs";
import { applyDefilementCost } from "../module/constants/ship-corruption.mjs";
import { resolveCanonicalItem, diffItemPatch } from "../module/seed/world-sync/match-diff.mjs";
import { voidStarCount, voidStarLayout, voidStarClass, voidZoneCount, voidElement } from "../module/constants/void-system.mjs";
import { generateEndemic, generateSystem } from "../module/constants/star-system.mjs";
import { SYSTEM_DEFAULTS } from "../module/data/defaults.mjs";

test("Книга Пустоты · все 147 таблиц непрерывны, у каждого результата один диапазон", () => {
  const sources = voidRollSources();
  assert.equal(sources.length, 147);
  assert.equal(new Set(sources.map(t => t.flags["warhammer-dbc"].voidId)).size, sources.length);
  for (const t of sources) {
    const faces = Number(t.formula.split("d")[1]);
    let first = 1;
    for (const r of t.results) {
      assert.equal(r.range[0], first, t.name);
      assert.ok(r.name.trim() && r.weight > 0);
      assert.equal(r.weight, r.range[1] - first + 1);
      first = r.range[1] + 1;
    }
    assert.equal(first, faces + 1, t.name);
  }
});

test("Справочник · главы I–XVI связывают таблицы, флот и все паспорта узлов без потерь", () => {
  const links = new Map(VOID_ROLLS.map((t, i) => [i, "Table." + i]));
  const actors = Array.from({ length: 71 }, (_, i) => ({ name: "NPC " + i, uuid: "Actor." + i }));
  const items = SHIP_COMPONENTS.map(i => ({ name: i.name, folder: i.folder.at(-1), page: i.system.voidPage,
    kind: i.system.kind, uuid: "Item." + i.system.voidId }));
  const chapters = voidJournalSources(links, actors, items);
  assert.equal(chapters.length, 16);
  assert.ok(chapters.every(j => j.pages.length && j.pages.every(p => p.name && p.text.content)));
  const text = chapters.flatMap(j => j.pages.map(p => p.text.content)).join("");
  assert.equal(new Set([...text.matchAll(/@UUID\[([^\]]+)\]/gu)].map(m => m[1])).size, 923);
  assert.ok(text.includes("Добавьте одну планету в каждую Системную зону"));
  assert.ok(!text.includes("[object Object]"));
});

test("Главы X, XII–XIV · источники, типы ритуалов, снаряды и штатные поля Foundry", () => {
  assert.equal(TALENT_LIBRARY.filter(e => e.folderParent === "Книга Пустоты").length, 76);
  assert.equal(NAVIGATOR_POWER_LIBRARY.length, 25);
  assert.equal(NAVIGATOR_POWER_LIBRARY.filter(p => p.system.freeSustain).length, 9);
  assert.equal(PSYCHIC_POWERS_LIBRARY.filter(p => p.system.book === "void").length, 36);
  const rites = RITUAL_PRESETS.filter(r => r.cat === "Корабельные");
  assert.equal(rites.length, 11);
  for (const r of rites) assert.ok(RITUAL_TYPES_MAP[r.type] && r.sk.length, r.n);
  assert.equal(VOID_NOVA_SHELLS.length, 7);
  assert.equal(VOID_TORPEDO_WARHEADS.length, 14);
  assert.equal(new Set(SHIP_EQUIPMENT.map(s => s.system.voidId).filter(Boolean)).size, 28);
  assert.equal(SYSTEM_DEFAULTS.Item.cargo.voidId, "");
});

test("Синхронизация отличает переименованные узлы и сохраняет встроенные, бесплатные и выбранные вручную параметры", () => {
  const c = SHIP_COMPONENTS.find(c => c.system.kind === "weapon" && c.system.power && c.system.sp);
  const base = { type: "component", name: "Имя в кампании", id: "local", system: structuredClone(c.system) };
  const id = c.system.voidId;
  const ids = new Map([[id, [c]]]);
  const catalog = { byType: new Map([["component", { voidIds: ids }]]) };
  assert.equal(resolveCanonicalItem(base, catalog).canonical, c);
  ids.set(id, [c, c]);
  assert.equal(resolveCanonicalItem(base, catalog), null);
  Object.assign(base.system, { voidBuiltIn: "hull", space: 0, power: 0, sp: 0, description: "устарело" });
  base.system.weapon.arc = "keel";
  const { upd } = diffItemPatch(base, c);
  assert.equal(upd["system.description"], c.system.description);
  for (const k of ["space", "power", "sp", "weapon.arc"]) assert.equal(upd["system." + k], undefined);
  base.system.voidBuiltIn = "";
  base.system.voidFreeNode = true;
  const patch = diffItemPatch(base, c).upd;
  assert.equal(patch["system.power"], c.system.power);
  assert.equal(patch["system.sp"], undefined);
});

test("Глава XI · расход морали только при приросте осквернения, включая вложенные обновления Foundry", () => {
  const s = { defilement: 19, crew: { morale: 4 } };
  const up = { system: { defilement: 24 } };
  applyDefilementCost(s, up);
  assert.equal(up.system.crew.morale, 0);
  const flat = { "system.defilement": 22 };
  applyDefilementCost(s, flat);
  assert.equal(flat["system.crew.morale"], 1);
  const immune = { "system.defilement": 49, "system.crewIsChaos": true };
  applyDefilementCost(s, immune);
  assert.equal(immune["system.crew.morale"], undefined);
  const lower = { system: { defilement: 18 } };
  applyDefilementCost(s, lower);
  assert.deepEqual(lower.system, { defilement: 18 });
});

test("Глава XV · d100, тип и класс звезды, центры орбит, зоны и эндемики", () => {
  for (const [a,b,n] of [[1,70,1],[71,85,2],[86,93,3],[94,97,4],[98,98,5],[99,99,6],[100,100,7]]) {
    for (let i = a; i <= b; i++) assert.equal(voidStarCount(i), n);
    for (let r = 1; r <= 10; r++) {
      const layout = voidStarLayout(n, r);
      assert.deepEqual(layout.groups.flat(), Array.from({length:n}, (_, i) => i));
      assert.equal(layout.hosts.length, layout.groups.length);
    }
  }
  assert.equal(voidStarClass(1,8), "blueWhiteStar");
  assert.equal(voidStarClass(4,8), "yellowWhiteStar");
  assert.equal(voidStarClass(10,5), "blackHole");
  assert.equal(voidZoneCount("blackHole","primaryBiosphere",1,"rich",5), 0);
  assert.equal(voidZoneCount("yellowDwarf","innerCauldron",0.2,"normal",5), 0);
  for (const zone of ["innerCauldron","primaryBiosphere","outerReaches"]) {
    assert.equal(voidElement(zone, 1), null);
    assert.equal(voidElement(zone, 100), "warpGate");
  }
  assert.equal(generateEndemic(1,1).archetype, "Высший хищник");
  assert.equal(generateEndemic(10,10).archetype, "Ядовитый ужас");
});

test("Глава XV · семь звёзд, связанные луны, обязательные миры и залежи переживают сериализацию", () => {
  const s = generateSystem({ stars:7, useNames:false, starClass:"yellowWhiteStar", inhabitants:["uninhabited"],
    guaranteedBodies:{planet:3}, features:["ruinedEmpire","haven"], life:"none" });
  const stars = s.bodies.filter(b => b.system.bodyType === "star");
  assert.equal(stars.length, 7);
  assert.equal(stars[0].system.starClass, "yellowWhiteStar");
  const planets = s.bodies.filter(b => b.system.bodyType === "planet");
  assert.ok(planets.length >= 6);
  assert.ok(planets.some(p => p.system.deposits.some(d => d.key === "xenosRuins")));
  assert.ok(planets.some(p => p.system.deposits.some(d => d.key === "archeotech")));
  for (const b of s.bodies) {
    assert.ok(!b._starClass && !b.system.endemic && !b.system.natives);
    if (b.system.parentId) assert.ok(s.bodies.some(p => p._id === b.system.parentId));
    if (b.system.bodyType === "planet") {
      assert.equal(typeof b.system.territories, "string");
      for (const key of ["voidTerritories","hiddenDeposits","deposits","gravityLabel","moonCount","appearance"]) {
        assert.ok(Object.hasOwn(SYSTEM_DEFAULTS.Item.celestialBody,key), key);
      }
    }
  }
});

test("Главы III и XVI · расход провизии эскадры берётся из паспортов корпусов", async () => {
  const { buildVoidAdversary } = await import("../module/seed/libraries/void-adversaries.mjs");
  const { PROFILE_CREW } = await import("../module/data/derived/void-profile.mjs");
  const { prepareShipData } = await import("../module/data/derived/ship.mjs");
  const { storesFor } = await import("../module/helpers/void-stores.mjs");
  for (const [id, [hull, crew]] of PROFILE_CREW) {
    const ship = buildVoidAdversary(id);
    prepareShipData(ship);
    const st = storesFor(ship);
    assert.equal(SHIP_COMPONENTS.find(c => c.system.voidId === hull).system.hull.people, crew);
    assert.equal(st.people, crew);
    assert.equal(st.monthlyUse, Math.ceil(crew * ship.system.crew.population / 500000));
  }
  const station = buildVoidAdversary("ork-attack-moon");
  station.system.voidStores.people = 62000;
  prepareShipData(station);
  assert.equal(storesFor(station).people, 62000);
});
