// tests/v0839-recap-rift-wizard.test.mjs
// Комплексный набор тестов для задач 3A (Хроника сессии), 3B (Варп-разломы ↔ Завеса/Навигация)
// и 4A (3-шаговый Мастер настройки мира).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  RECAP_CATEGORIES,
  MAX_RECAP_ENTRIES,
  defaultRecapState,
  appendRecapEntry,
  buildSessionRecapHTML,
  classifyChatMessageForRecap,
  formatRecapTime
} from "../module/apps/session-recap.mjs";

import {
  pointInPolygon,
  locateShipInSectorAtlas,
  evaluateShipWarpRiftHazard,
  applyRiftOverride
} from "../module/apps/veil/rift-context.mjs";

import { _newJourney } from "../module/apps/veil/state.mjs";
import { occNavMod, resolveJourneyRiftHazard } from "../module/apps/veil/warp-journey.mjs";

import {
  WIZARD_THEME_KEYS,
  WIZARD_SECTOR_PRESETS,
  STARTER_HULL_PRESETS,
  normalizeThemeKey,
  shouldAutoOpenWorldSetup,
  buildStarterShipData,
  buildStarterLeaderData
} from "../module/apps/world-setup-wizard.mjs";

const ROOT = process.cwd();

test("3A. Session Recap: appendRecapEntry deduplicates within 5s, trims to 180, never mutates input", () => {
  const t0 = new Date(2026, 0, 1, 20, 15, 0).getTime();
  const st0 = defaultRecapState(t0);
  assert.equal(st0.sessionNumber, 1);
  assert.deepEqual(st0.entries, []);

  const st1 = appendRecapEntry(st0, {
    category: "travel",
    title: "Варп-переход к Сумеречному Затону",
    detail: "7 суток пути",
    actorName: "Авангард",
    ts: t0 + 1000
  });
  assert.equal(st0.entries.length, 0, "input state must not be mutated");
  assert.equal(st1.entries.length, 1);

  // Identical within 5s → deduplicated
  const stDup = appendRecapEntry(st1, {
    category: "travel",
    title: "Варп-переход к Сумеречному Затону",
    detail: "7 суток пути",
    actorName: "Авангард",
    ts: t0 + 4500
  });
  assert.equal(stDup.entries.length, 1, "rapid identical event within 5s must deduplicate");

  // Same event after >5s → allowed
  const stLater = appendRecapEntry(st1, {
    category: "travel",
    title: "Варп-переход к Сумеречному Затону",
    detail: "7 суток пути",
    actorName: "Авангард",
    ts: t0 + 7000
  });
  assert.equal(stLater.entries.length, 2);

  // Trim to MAX_RECAP_ENTRIES (180)
  let big = defaultRecapState(t0);
  for (let i = 0; i < 205; i++) {
    big = appendRecapEntry(big, {
      category: "note",
      title: `Событие #${i}`,
      ts: t0 + i * 10000
    });
  }
  assert.equal(big.entries.length, MAX_RECAP_ENTRIES);
  assert.equal(big.entries[0].title, "Событие #25");
  assert.equal(big.entries[179].title, "Событие #204");
});

test("3A. Session Recap: buildSessionRecapHTML groups cleanly, escapes XSS, and has ZERO M41/M42 dates", () => {
  assert.deepEqual(Object.keys(RECAP_CATEGORIES), ["travel", "combat", "fate", "clock", "note"]);
  const t0 = new Date(2026, 0, 1, 19, 5, 0).getTime();
  let st = { sessionNumber: 4, startedAt: t0, entries: [] };
  st = appendRecapEntry(st, { category: "travel", title: "Ауспекс <script>alert(1)</script>", detail: "Найдена станция", actorName: "Авангард", ts: t0 + 60_000 });
  st = appendRecapEntry(st, { category: "combat", title: "Крит по культисту", detail: "Раны -6", actorName: "Инквизитор", ts: t0 + 120_000 });
  st = appendRecapEntry(st, { category: "fate", title: "Сделка закрыта", detail: "Продано сырьё", ts: t0 + 180_000 });

  const html = buildSessionRecapHTML(st, { sessionTitle: "Тени <img onerror=1>" });
  assert.ok(html.includes("Сессия #4"));
  assert.ok(html.includes(formatRecapTime(t0)));
  assert.ok(html.includes("Странствия и Разведка"));
  assert.ok(html.includes("Сражения и Криты"));
  assert.ok(html.includes("Судьба, Бесчестье и Сделки"));
  assert.ok(!html.includes("<script>alert(1)</script>"), "must escape HTML in entry title");
  assert.ok(!html.includes("<img onerror=1>"), "must escape HTML in session title");
  assert.doesNotMatch(html, /\bM4[12]\b|М4[12]|000\.M/i, "must NEVER contain M41/M42 Imperial calendar dates");
});

test("3A. Session Recap: classifyChatMessageForRecap detects all 6 event types and skips recap posts", () => {
  const warp = classifyChatMessageForRecap({
    speaker: { alias: "Варп-навигация" },
    content: `<div class="wh-roll-result sx-jump-card"><div class="roll-header">⟁ Варп-переход: Авангард</div><div class="roll-threshold">Рэнос → Мракодол · 6 сут.</div></div>`
  });
  assert.equal(warp?.category, "travel");

  // GM duplicate whisper card skipped
  const warpGm = classifyChatMessageForRecap({
    content: `<div class="wh-roll-result sx-jump-card gm"><div class="roll-header">Варп-переход — для Мастера</div></div>`
  });
  assert.equal(warpGm, null);

  const auspex = classifyChatMessageForRecap({
    speaker: { alias: "Ауспекс · Авангард" },
    content: `<div class="wh-roll-result"><div class="roll-header">◎ Ауспекс-разведка: Осколок-VIII</div><div class="roll-outcome">Сканирование успешно (3 СУ)!</div></div>`
  });
  assert.equal(auspex?.category, "travel");

  const crit = classifyChatMessageForRecap({
    content: `<div class="wh-roll-result"><div class="roll-header">Урон → Еретик</div><div class="dmg-critical-block"><b>Критический урон</b> · отрицательные раны: <b>4</b></div></div>`
  });
  assert.equal(crit?.category, "combat");

  const fate = classifyChatMessageForRecap({
    speaker: { alias: "Сенешаль" },
    content: `<div class="wh-roll-result"><div class="roll-header">⚡ Второе Дыхание (Очки Боли −1) — Сенешаль</div><div>Осталось Очков Боли: 2 / 3.</div></div>`
  });
  assert.equal(fate?.category, "fate");

  const trade = classifyChatMessageForRecap({
    content: `<div class="wh-roll-result"><div class="roll-header">📦 Сделка закрыта — Ржавая Арка</div><div class="roll-threshold">Списано 400 ОЦ</div></div>`
  });
  assert.equal(trade?.category, "fate");

  const clock = classifyChatMessageForRecap({
    content: `<div class="wh-veil-chat"><div class="wv-chat-head">◈ ИСТОНЧЕНИЕ ЗАВЕСЫ ◈</div><div class="wv-chat-total">+4</div></div>`
  });
  assert.equal(clock?.category, "clock");

  const selfPost = classifyChatMessageForRecap({
    flags: { "warhammer-dbc": { sessionRecapPost: true } },
    content: `<div class="wh-roll-result"><div class="roll-header">Сводка сессии #1</div></div>`
  });
  assert.equal(selfPost, null);
});

test("3B. Warp-Rift Context: pointInPolygon raycasting & exact modifier math (tiers 1..3 + storm + cap)", () => {
  const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
  assert.equal(pointInPolygon([50, 50], square), true);
  assert.equal(pointInPolygon([150, 50], square), false);
  assert.equal(pointInPolygon([-10, 20], square), false);
  assert.equal(pointInPolygon([50, 50], [[0, 0], [10, 0]]), false);

  const makeSys = (id, name, rifts) => ({
    id,
    type: "starSystem",
    name,
    items: rifts.map((r, i) => ({
      id: `rf_${i}`,
      name: r.name,
      type: "celestialBody",
      system: { bodyType: "warpRift", riftTier: r.tier, riftPath: r.path || [] }
    }))
  });

  const atlas = {
    _v: 3,
    ships: {
      shipCalm: { sys: "sysCalm" },
      shipT1: { sys: "sysT1" },
      shipT2Storm: { sys: "sysT2" },
      shipT3Storm: { sys: "sysT3" },
      shipStormOnly: { sys: "sysCalmStorm" }
    },
    pos: {
      sysCalm: [500, 500],
      sysT1: [600, 500],
      sysT2: [50, 50],
      sysT3: [60, 60],
      sysCalmStorm: [40, 40]
    },
    zones: [
      { id: "z1", name: "Око Бури", kind: "warpstorm", poly: square },
      { id: "z2", name: "Туманность", kind: "nebula", poly: [[450, 450], [550, 450], [550, 550], [450, 550]] }
    ],
    _extra: {
      sec2: {
        ships: { shipExtra: { sys: "sysT3" } },
        pos: { sysT3: [10, 10] },
        zones: []
      }
    }
  };

  const systems = [
    makeSys("sysCalm", "Тихая Гавань", []),
    makeSys("sysCalmStorm", "Штормовая Тишь", []),
    makeSys("sysT1", "Шрам-1", [{ name: "Малая Брешь", tier: 1 }]),
    makeSys("sysT2", "Разлом-2", [
      { name: "Рваный Шрам", tier: 1 },
      { name: "Штормовая Прореха", tier: 2, path: [[0, 0], [120, 40], [220, 10]] }
    ]),
    makeSys("sysT3", "Пасть Цикатрикса", [
      { name: "Малый Цикатрикс", tier: 3, path: [[-100, 0], [0, 50], [180, 120]] }
    ])
  ];

  // Calm system inside nebula (not warpstorm) → zero hazard
  const calm = evaluateShipWarpRiftHazard({ shipActor: { id: "shipCalm" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(calm.hasHazard, false);
  assert.equal(calm.veilBonus, 0);
  assert.equal(calm.navPenalty, 0);
  assert.equal(calm.gellarRequired, false);

  // Tier 1 only
  const t1 = evaluateShipWarpRiftHazard({ shipActor: { id: "shipT1" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(t1.hasHazard, true);
  assert.equal(t1.maxRiftTier, 1);
  assert.equal(t1.inSectorStorm, false);
  assert.equal(t1.veilBonus, 2);
  assert.equal(t1.psyPhenomenaMod, 10);
  assert.equal(t1.navPenalty, -5);
  assert.equal(t1.encounterBonus, 10);
  assert.equal(t1.gellarRequired, true);
  assert.equal(t1.sources.length, 1);

  // Sector storm only
  const stormOnly = evaluateShipWarpRiftHazard({ shipActor: { id: "shipStormOnly" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(stormOnly.hasHazard, true);
  assert.equal(stormOnly.maxRiftTier, 0);
  assert.equal(stormOnly.inSectorStorm, true);
  assert.equal(stormOnly.veilBonus, 5);
  assert.equal(stormOnly.psyPhenomenaMod, 15);
  assert.equal(stormOnly.navPenalty, -15);
  assert.equal(stormOnly.encounterBonus, 20);
  assert.equal(stormOnly.gellarRequired, true);

  // Tier 2 (drawn path) + Sector Storm → additive
  const t2s = evaluateShipWarpRiftHazard({ shipActor: { id: "shipT2Storm" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(t2s.maxRiftTier, 2);
  assert.equal(t2s.drawnPathCount, 1);
  assert.equal(t2s.inSectorStorm, true);
  assert.equal(t2s.veilBonus, 9);
  assert.equal(t2s.psyPhenomenaMod, 30);
  assert.equal(t2s.navPenalty, -25);
  assert.equal(t2s.encounterBonus, 40);
  assert.equal(t2s.sources.length, 3);

  // Tier 3 + Sector Storm → veilBonus capped at +12 (7+5=12)
  const t3s = evaluateShipWarpRiftHazard({ shipActor: { id: "shipT3Storm" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(t3s.maxRiftTier, 3);
  assert.equal(t3s.veilBonus, 12);
  assert.equal(t3s.psyPhenomenaMod, 40);
  assert.equal(t3s.navPenalty, -35);
  assert.equal(t3s.encounterBonus, 50);

  // Extra atlas slot lookup
  const locExtra = locateShipInSectorAtlas("shipExtra", atlas);
  assert.equal(locExtra?.sysId, "sysT3");
  const extraHaz = evaluateShipWarpRiftHazard({ shipActor: { id: "shipExtra" }, sectorAtlas: atlas, starSystems: systems });
  assert.equal(extraHaz.maxRiftTier, 3);
  assert.equal(extraHaz.veilBonus, 7);
  assert.equal(extraHaz.navPenalty, -20);

  // GM override (`ignoreRiftHazard`) zeroes active modifiers & occNavMod
  const overridden = applyRiftOverride(t3s, true);
  assert.equal(overridden.hasHazard, false);
  assert.equal(overridden.navPenalty, 0);
  assert.equal(overridden.veilBonus, 0);

  const j = { ..._newJourney(), shipId: "shipT3Storm", occulum: "damaged" };
  assert.equal(occNavMod(j, t3s), -55, "occulum -20 + rift/storm -35 = -55");
  j.ignoreRiftHazard = true;
  assert.equal(occNavMod(j, t3s), -20, "ignoreRiftHazard restores occulum-only -20");

  const resolved = resolveJourneyRiftHazard({ ..._newJourney(), shipId: "shipT2Storm" }, { sectorAtlas: atlas, actors: systems });
  assert.equal(resolved.active.navPenalty, -25);
});

test("4A. World Setup Wizard: auto-open predicate, theme aliases, starter actors & presets", () => {
  // Auto-open strictly ONLY when GM + not done + 0 systems + 0 characters
  assert.equal(shouldAutoOpenWorldSetup({ isGM: true, setupDone: false, systemActorsCount: 0, characterActorsCount: 0 }), true);
  assert.equal(shouldAutoOpenWorldSetup({ isGM: false, setupDone: false, systemActorsCount: 0, characterActorsCount: 0 }), false);
  assert.equal(shouldAutoOpenWorldSetup({ isGM: true, setupDone: true, systemActorsCount: 0, characterActorsCount: 0 }), false);
  assert.equal(shouldAutoOpenWorldSetup({ isGM: true, setupDone: false, systemActorsCount: 1, characterActorsCount: 0 }), false);
  assert.equal(shouldAutoOpenWorldSetup({ isGM: true, setupDone: false, systemActorsCount: 0, characterActorsCount: 2 }), false);
  assert.equal(shouldAutoOpenWorldSetup({}), false);

  // Themes (all 8 + imperial alias)
  assert.equal(WIZARD_THEME_KEYS.length, 8);
  assert.equal(normalizeThemeKey("necron"), "necron");
  assert.equal(normalizeThemeKey("imperial"), "imperium");
  assert.equal(normalizeThemeKey("imperium"), "imperium");
  assert.equal(normalizeThemeKey("haemonculi"), "haemonculi");
  assert.equal(normalizeThemeKey("unknown"), "imperium");

  // Sector presets
  assert.deepEqual(WIZARD_SECTOR_PRESETS.map(p => p.key), ["empty", "silenceReach", "imperium"]);
  assert.deepEqual(Object.keys(STARTER_HULL_PRESETS), ["frigate", "raider", "lightCruiser", "cruiser"]);

  // Starter actors payload
  const ship = buildStarterShipData({ name: "Неукротимый", hullClass: "lightCruiser", campaignMode: "rogueTrader" });
  assert.equal(ship.type, "ship");
  assert.equal(ship.name, "Неукротимый");
  assert.equal(ship.system.shipType, "lightCruiser");
  assert.equal(ship.system.shipRelation, "player");
  assert.equal(ship.system.hullIntegrity.max, 58);

  const leader = buildStarterLeaderData({ name: "Лорд Вальдемар", campaignMode: "inquisition" });
  assert.equal(leader.type, "character");
  assert.equal(leader.name, "Лорд Вальдемар");
  assert.equal(leader.system.isRogueTrader, false);
  assert.equal(leader.system.archetype, "Инквизитор");
});

test("Invariants: line counts < 1000, zero backdrop-filter, and central UI/GM/Settings wiring", () => {
  const touchedMjs = [
    "module/apps/session-recap.mjs",
    "module/apps/veil/rift-context.mjs",
    "module/apps/world-setup-wizard.mjs",
    "module/apps/veil/state.mjs",
    "module/apps/veil/warp-journey.mjs",
    "module/apps/veil/app.mjs",
    "module/apps/gm-console/boot.mjs",
    "module/apps/gm-console/command-palette.mjs",
    "module/apps/gm-console/gm-screen-actions.mjs",
    "module/boot/ui.mjs",
    "module/apps/settings/render-sections.mjs",
    "module/apps/settings/wire.mjs"
  ];

  for (const rel of touchedMjs) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines < 1000, `${rel} must stay strictly < 1000 lines (got ${lines})`);
    assert.doesNotMatch(src, /backdrop-filter/i, `${rel} must not use backdrop-filter`);
  }

  const navTpl = fs.readFileSync(path.join(ROOT, "templates/apps/veil/tab-nav.hbs"), "utf8");
  assert.ok(navTpl.includes("Влияние Варп-разломов и Штормов"));
  assert.ok(navTpl.includes('name="jIgnoreRift"'));
  assert.doesNotMatch(navTpl, /backdrop-filter/i);

  const bootUi = fs.readFileSync(path.join(ROOT, "module/boot/ui.mjs"), "utf8");
  assert.ok(bootUi.includes("registerSessionRecapHooks"));
  assert.ok(bootUi.includes("maybeAutoOpenWorldSetup"));
  assert.ok(bootUi.includes("openSessionRecap"));
  assert.ok(bootUi.includes("openWorldSetupWizard"));

  const cmdPal = fs.readFileSync(path.join(ROOT, "module/apps/gm-console/command-palette.mjs"), "utf8");
  assert.ok(cmdPal.includes("Хроника сессии (Recap)"));
  assert.ok(cmdPal.includes("Мастер настройки мира"));

  const gmAct = fs.readFileSync(path.join(ROOT, "module/apps/gm-console/gm-screen-actions.mjs"), "utf8");
  assert.ok(gmAct.includes('case "sessionRecap"'));
  assert.ok(gmAct.includes('case "worldSetupWizard"'));

  const setSec = fs.readFileSync(path.join(ROOT, "module/apps/settings/render-sections.mjs"), "utf8");
  assert.ok(setSec.includes("Открыть Мастер настройки мира"));
  assert.ok(setSec.includes("Хроника сессии"));

  const setWire = fs.readFileSync(path.join(ROOT, "module/apps/settings/wire.mjs"), "utf8");
  assert.ok(setWire.includes("open-world-setup-wizard"));
  assert.ok(setWire.includes("open-session-recap"));
});
