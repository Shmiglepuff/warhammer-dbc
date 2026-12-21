// tests/gm-console.test.mjs
// Комплексные автотесты «Пульта Ведущего 2.0» для warhammer-dbc:
//   • SystemAdapter (RU/EN алиасы, карточки героев, Zero-Trust verifyCheckMessage)
//   • Zero-Leak раздатки (secretText никогда не попадает в публичный payload)
//   • 40k Превосходство числом (+10 / +20)
//   • 11 inline-enrichers (RU + EN)
//   • SVG-часы прогресса и раскладка клавиатуры
//   • Строгие инварианты репозитория: HBS < 300 LOC, 0 backdrop-filter, socket:true, чистый boot-граф

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { flipKeyboardLayout, signedMod } from "../module/apps/gm-console/util.mjs";
import {
  resolveSkillKey, resolveStatusId, getHeroCardData, verifyCheckMessage,
  extractLootFromActor, computeSkillInfo, BUILTIN_TABLES_40K, rollBuiltin40kTable
} from "../module/apps/gm-console/adapter.mjs";
import { mountGmConsoleLauncher } from "../module/apps/gm-console/boot.mjs";
import { applyRelationsOpAsGM } from "../module/apps/relations/store.mjs";
import { computeOutnumberingBonus } from "../module/apps/gm-console/combat-enhancements.mjs";
import { buildPublicHandoutPayload } from "../module/apps/gm-console/handouts-spotlight.mjs";
import { buildClockSvg } from "../module/apps/gm-console/clocks-timers.mjs";
import { parseEnricherTag } from "../module/apps/gm-console/enrichers.mjs";
import { computeAlarmStage } from "../module/apps/gm-console/chase-stealth-40k.mjs";
import { evaluateEncounterThreat } from "../module/apps/gm-console/encounter-director.mjs";
import {
  evaluateEncounterBalance, buildEncounterSpawnCoords, EncounterBuilderApp
} from "../module/apps/gm-console/encounter-builder.mjs";
import { generateMissionBlueprint } from "../module/apps/gm-console/gm-generators-40k.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("RU/EN skill and status alias resolution covers Warhammer DBC canon", () => {
  assert.equal(resolveSkillKey("awareness"), "awareness");
  assert.equal(resolveSkillKey("Бдительность"), "awareness");
  assert.equal(resolveSkillKey("бдит"), "awareness");
  assert.equal(resolveSkillKey("Уклонение"), "dodge");
  assert.equal(resolveSkillKey("Воля"), "char:wp");
  assert.equal(resolveSkillKey("WS"), "char:ws");
  assert.equal(resolveSkillKey("Страх"), "fear");

  assert.equal(resolveStatusId("stunned"), "stunned");
  assert.equal(resolveStatusId("Оглушён"), "stunned");
  assert.equal(resolveStatusId("подавлен"), "pinned");
  assert.equal(resolveStatusId("горит"), "burning");
  assert.equal(resolveStatusId("кровотечение"), "bleeding");
  assert.equal(resolveStatusId("ярость"), "frenzied");
});

test("keyboard layout flip and signedMod helpers", () => {
  assert.equal(flipKeyboardLayout("pfdtcf"), "завеса");
  assert.equal(signedMod(20), "+20");
  assert.equal(signedMod(-10), "−10");
  assert.equal(signedMod(0), "+0");
});

test("getHeroCardData selects contextual 2nd bar and renders 6 facts + active pills", () => {
  const techpriest = {
    id: "tp1", uuid: "Actor.tp1", name: "Магос Верн", img: "icons/svg/mystery-man.svg",
    system: {
      archetype: "Техножрец", alignment: "loyalist",
      wounds: { value: 6, max: 14, critical: 2 },
      cognition: { value: 4, max: 6 },
      fatigue: { value: 1, max: 6 },
      armor: { head: 6, body: 8 },
      characteristics: { t: { total: 40, bonus: 4 }, wp: { total: 45, bonus: 4 }, ag: { total: 30, bonus: 3 }, per: { total: 40, bonus: 4 }, ws: { total: 35, bonus: 3 } },
      skills: { dodge: { total: 30 }, parry: { total: 35 }, awareness: { total: 50 } },
      fate: { value: 2, max: 3 },
      corruption: { value: 5 }, insanity: { value: 3 },
      experience: { total: 1000, spent: 400, current: 600 },
      psyker: { rating: 0 }, profitFactor: 35,
      conditions: { stunned: true, stunnedRounds: 2, bleeding: true }
    },
    items: [],
    testUserPermission: () => false
  };
  const card = getHeroCardData(techpriest);
  assert.equal(card.wounds.tone, "crit");
  assert.equal(card.bar2.key, "cognition");
  assert.equal(card.bar2.value, 4);
  assert.equal(card.bar2.max, 6);
  assert.equal(card.facts.length, 6);
  assert.ok(card.pills.some(p => p.id === "critical"));
  assert.ok(card.pills.some(p => p.id === "stunned"));
  assert.ok(card.pills.some(p => p.id === "bleeding"));
  assert.equal(computeSkillInfo(techpriest, "awareness").threshold, 50);
});

test("Zero-Trust verifyCheckMessage accepts genuine 1d100 rolls and blocks forged claims", () => {
  const caller = { id: "u1", isGM: false };
  const prompt = { id: "p1", skillKey: "awareness", mod: -10 };
  const genuineMsg = {
    author: { id: "u1" },
    rolls: [{ total: 22, formula: "1d100", dice: [{ faces: 100, number: 1 }] }],
    flags: { "warhammer-dbc": { gmcCheck: { promptId: "p1", threshold: 45, mode: "normal" } } }
  };
  const ok = verifyCheckMessage(genuineMsg, caller, prompt);
  assert.equal(ok.ok, true);
  assert.equal(ok.success, true);
  assert.equal(ok.rollVal, 22);
  assert.equal(ok.deg, 3);

  // Forged author mismatch
  assert.equal(verifyCheckMessage({ ...genuineMsg, author: { id: "u2" } }, caller, prompt), null);
  // Forged promptId mismatch
  const wrongPrompt = {
    ...genuineMsg,
    flags: { "warhammer-dbc": { gmcCheck: { promptId: "other", threshold: 45, mode: "normal" } } }
  };
  assert.equal(verifyCheckMessage(wrongPrompt, caller, prompt), null);
  // Forged non-d100 die (e.g. 1d6)
  const forgedDie = {
    ...genuineMsg,
    rolls: [{ total: 1, formula: "1d6", dice: [{ faces: 6, number: 1 }] }]
  };
  assert.equal(verifyCheckMessage(forgedDie, caller, prompt), null);
});

test("Zero-Leak handout payload NEVER leaks secretText", () => {
  const pub = buildPublicHandoutPayload({
    id: "h1", title: "Вокс-перехват", style: "slate",
    body: "Публичная сводка", secretText: "СЕКРЕТНЫЕ КООРДИНАТЫ БАЗЫ",
    secretSkill: "logic", secretMod: -20
  });
  assert.equal(pub.hasSecret, true);
  assert.equal("secretText" in pub, false);
  assert.ok(!JSON.stringify(pub).includes("СЕКРЕТНЫЕ КООРДИНАТЫ"));
});

test("40k Outnumbering bonus follows DoomBC rules (+10 at 2:1, +20 at 3:1+)", () => {
  assert.equal(computeOutnumberingBonus(1, "melee"), 0);
  assert.equal(computeOutnumberingBonus(2, "melee"), 10);
  assert.equal(computeOutnumberingBonus(3, "melee"), 20);
  assert.equal(computeOutnumberingBonus(5, "melee"), 20);
  assert.equal(computeOutnumberingBonus(4, "ranged"), 0);
});

test("extractLootFromActor filters out natural weapons and traits", () => {
  const actor = {
    uuid: "Actor.mob1",
    items: [
      { id: "i1", name: "Болт-пистолет", type: "weapon", img: "icons/svg/sword.svg", system: { weaponClass: "pistol", quantity: 1 } },
      { id: "i2", name: "Когти зверя", type: "weapon", img: "icons/svg/sword.svg", system: { weaponClass: "natural" } },
      { id: "i3", name: "Страх 2", type: "trait", img: "icons/svg/aura.svg", system: {} },
      { id: "i4", name: "Фраг-граната", type: "gear", img: "icons/svg/bomb.svg", system: { qty: 2 } }
    ]
  };
  const loot = extractLootFromActor(actor);
  assert.equal(loot.length, 2);
  assert.deepEqual(loot.map(x => x.name), ["Болт-пистолет", "Фраг-граната"]);
});

test("All 13 inline enricher tags parse cleanly in Russian and English", () => {
  const samples = [
    ["check", "awareness -20", "check"],
    ["проверка", "бдительность -20", "check"],
    ["damage", "2d10+4 E pen=4 loc=Торс", "damage"],
    ["урон", "1d10+3 I", "damage"],
    ["status", "оглушён 2", "status"],
    ["award", "xp=200 pf=1", "award"],
    ["scene", "Нижний улей", "scene"],
    ["sound", "klaxon", "sound"],
    ["music", "Бой", "music"],
    ["show", "Перехват", "show"],
    ["clock", "Охота +1", "clock"],
    ["veil", "+2 Ритуал", "veil"],
    ["завеса", "-1", "veil"],
    ["terror", "+1 dark", "terror"],
    ["взлом", "", "hack"],
    ["wave", "Засада", "wave"],
    ["волна", "Десант", "wave"],
    ["trade", "black_market", "trade"],
    ["торговля", "Чёрный рынок", "trade"],
    ["биржа", "", "trade"]
  ];
  for (const [cmd, args, expected] of samples) {
    const parsed = parseEnricherTag(cmd, args);
    assert.ok(parsed, `failed to parse /${cmd}`);
    assert.equal(parsed.cmd, expected);
  }
  assert.equal(parseEnricherTag("trade", "").gmOnly, false);
  assert.equal(parseEnricherTag("unknowncmd", ""), null);
});

test("v0.7.0 integration: Curze Visions table, GM-only launcher, and personal/official bond coexistence", async () => {
  assert.ok(BUILTIN_TABLES_40K.some(t => t.key === "curzeVisions"), "curzeVisions must be in BUILTIN_TABLES_40K");
  const vision = await rollBuiltin40kTable("curzeVisions", { silent: true });
  assert.ok(vision && vision.title && vision.body, "curzeVisions roll must return title & body");

  // Launcher must stay invisible for non-GM users
  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: false } };
    assert.equal(mountGmConsoleLauncher(), null);

    // Creating a personal bond alone must NEVER create an official "contact" link
    let freshReg = { knownNpcs: {}, factions: {}, links: [], layout: {} };
    const gmUser = { id: "gm1", isGM: true };
    const actors = new Map([
      ["pcA", { id: "pcA", type: "character", hasPlayerOwner: true }],
      ["pcB", { id: "pcB", type: "character", hasPlayerOwner: true }]
    ]);
    globalThis.game = {
      user: gmUser,
      users: { activeGM: gmUser },
      actors: { get: (id) => actors.get(id) || null, contents: [...actors.values()] },
      settings: {
        get: () => freshReg,
        set: async (_ns, _key, val) => { freshReg = val; }
      }
    };
    const okOnlyPers = await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pcA", toId: "pcB", bondScope: "personal", personalKind: "colleague", affinity: 15, mutual: true }
    }, gmUser);
    assert.equal(okOnlyPers, true);
    assert.equal(freshReg.links.length, 1, "creating a personal bond must create exactly 1 link");
    assert.equal(freshReg.links[0].bondScope, "personal");
    assert.equal(freshReg.links[0].kind, "", "personal link must not carry phantom official 'contact' kind");
    assert.equal(freshReg.links.filter(l => l.bondScope !== "personal").length, 0, "no official 'contact' link may be created");

    // Personal + official bond coexistence on the exact same actor pair
    let savedReg = { knownNpcs: {}, factions: {}, links: [], layout: {} };
    globalThis.game.settings = {
      get: () => savedReg,
      set: async (_ns, _key, val) => { savedReg = val; }
    };
    const okOff = await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pcA", toId: "pcB", bondScope: "official", kind: "contact", trust: 1 }
    }, gmUser);
    assert.equal(okOff, true);
    const okPers = await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pcA", toId: "pcB", bondScope: "personal", personalKind: "friend", affinity: 65 }
    }, gmUser);
    assert.equal(okPers, true);
    assert.equal(savedReg.links.length, 2, "official and personal links between same pair must coexist!");
    assert.ok(savedReg.links.some(l => l.bondScope === "official"));
    assert.ok(savedReg.links.some(l => l.bondScope === "personal" && l.personalKind === "friend"));

    // Converting official link to personal when a personal link already exists deduplicates cleanly
    const offLink = savedReg.links.find(l => l.bondScope === "official");
    const okConv = await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...offLink, bondScope: "personal", personalKind: "comrade", affinity: 40 }
    }, gmUser);
    assert.equal(okConv, true);
    assert.equal(savedReg.links.length, 1, "converting scope must deduplicate colliding same-pair personal link");
    assert.equal(savedReg.links[0].bondScope, "personal");
  } finally {
    globalThis.game = prevGame;
  }
});

test("SVG clock builder renders valid segmented clock", () => {
  const svg = buildClockSvg(6, 3, "crimson");
  assert.ok(svg.startsWith("<svg "));
  assert.equal((svg.match(/<path /g) || []).length, 6);
  assert.equal((svg.match(/fill-opacity="0.88"/g) || []).length, 3);
});

test("Chase/Stealth alarm stages, Encounter threat evaluator, and 40k Mission generator", () => {
  assert.equal(computeAlarmStage(0, 6).key, "calm");
  assert.equal(computeAlarmStage(2, 6).key, "suspicion");
  assert.equal(computeAlarmStage(4, 6).key, "search");
  assert.equal(computeAlarmStage(6, 6).key, "alarm");

  const party = [
    { system: { wounds: { max: 14 }, armor: { body: 4 } } },
    { system: { wounds: { max: 16 }, armor: { body: 6 } } }
  ];
  const easy = evaluateEncounterThreat([{ qty: 1, power: 14, scale: "minion" }], party);
  assert.equal(easy.label, "Лёгкая");
  const deadly = evaluateEncounterThreat([{ qty: 4, power: 20, scale: "boss" }], party);
  assert.equal(deadly.tone, "danger");

  const m = generateMissionBlueprint("Операция «Тест»");
  assert.equal(m.title, "Операция «Тест»");
  assert.equal(m.clues.length, 3);
  assert.ok(m.xp >= 200 && m.pf >= 1);
});

test("Repository invariants: socket:true, HBS < 300 LOC, zero backdrop-filter, pure lazy boot", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  assert.equal(manifest.socket, true);

  const tplDir = path.join(ROOT, "templates", "apps", "gm-console");
  const hbsFiles = fs.readdirSync(tplDir).filter(f => f.endsWith(".hbs"));
  assert.ok(hbsFiles.length >= 14);
  for (const f of hbsFiles) {
    const lines = fs.readFileSync(path.join(tplDir, f), "utf8").split(/\r?\n/).length;
    assert.ok(lines < 300, `${f} has ${lines} lines (>= 300 LOC limit!)`);
  }

  const css = fs.readFileSync(path.join(ROOT, "styles", "ui", "gm-console.css"), "utf8");
  assert.ok(!/backdrop-filter\s*:/i.test(css), "gm-console.css must NOT use backdrop-filter!");

  const bootSrc = fs.readFileSync(path.join(ROOT, "module", "apps", "gm-console", "boot.mjs"), "utf8");
  assert.ok(!/import\s+.*from\s+["']\.\/(?:gm-screen|command-palette|campaign-hub|soundboard|handouts-spotlight|combat-enhancements|adapter)\.mjs["']/i.test(bootSrc),
    "boot.mjs must NOT statically import heavy GM Console modules!");

  // Regression guard: GM Console AppV2 windows must NOT add wh-cog / wh-holo classes
  // (styles/themes/rogue-trader.css & cog-casing.css have !important button/content rules that hijack .wh-gmc-app!)
  const gmcAppFiles = [
    "gm-screen.mjs", "campaign-hub.mjs", "chase-stealth-40k.mjs", "clocks-timers.mjs",
    "downtime-40k.mjs", "encounter-director.mjs", "gm-generators-40k.mjs",
    "handouts-spotlight.mjs", "soundboard.mjs"
  ];
  for (const f of gmcAppFiles) {
    const src = fs.readFileSync(path.join(ROOT, "module", "apps", "gm-console", f), "utf8");
    const clsMatch = src.match(/classes\s*:\s*\[[^\]]*\]/);
    assert.ok(clsMatch, `${f} must declare classes array`);
    assert.ok(!/["']wh-(?:cog|holo)["']/.test(clsMatch[0]), `${f} must not include wh-cog/wh-holo in classes: ${clsMatch[0]}`);
  }

  const relGraphLines = fs.readFileSync(path.join(ROOT, "templates", "apps", "relations-graph.hbs"), "utf8").split(/\r?\n/).length;
  assert.ok(relGraphLines < 300, `relations-graph.hbs has ${relGraphLines} lines (>= 300 LOC limit!)`);

  // Regression guards for Command Palette & GM Screen polish (casing footer, row height, single-row cats, 1-col tables, tabular diff numerals)
  assert.match(css, /button\.gmc-pal-row[\s\S]{0,240}height:\s*auto\s*!important/, "Command Palette rows must override fixed Foundry button height");
  assert.match(css, /\.gmc-pal-cats\s*\{[^}]*flex-wrap:\s*nowrap/, "Command Palette categories must stay on a single row");
  assert.match(css, /\.gmc-tbl-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/, "GM Screen canonical tables must use full-width 1-col rows");
  assert.match(css, /\.gmc-diff-tile\s+b\s*\{[^}]*font-family:\s*var\(--gmc-f-num\)/, "Difficulty tile numerals must use tabular --gmc-f-num");

  const casingCss = fs.readFileSync(path.join(ROOT, "styles", "cog", "cog-casing.css"), "utf8");
  const themeCasingCss = fs.readFileSync(path.join(ROOT, "styles", "themes", "casing.css"), "utf8");
  assert.match(casingCss, /\.application\.wh-gmc-app\s*>\s*\.whc-casing/, "cog-casing.css must style .whc-casing on .wh-gmc-app windows");
  assert.match(themeCasingCss, /\.whc-casing\s+\.whc-litany\[data-t\]/, "themes/casing.css must hide inactive [data-t] litanies on any .whc-casing");

  const palSrc = fs.readFileSync(path.join(ROOT, "module", "apps", "gm-console", "command-palette.mjs"), "utf8");
  assert.doesNotMatch(palSrc, /7 мини-игр|13 inline-тегов/, "Command Palette copy must reflect 18 hacking minigames and 14 inline tags");
});

test("GM Encounter Builder: evaluateEncounterBalance, buildEncounterSpawnCoords, and GM Screen wiring", () => {
  const party = [
    { system: { wounds: { max: 14 }, characteristics: { ws: { total: 40 }, bs: { total: 35 } }, armor: { body: 4 } } },
    { system: { wounds: { max: 15 }, characteristics: { ws: { total: 35 }, bs: { total: 45 } }, armor: { body: 4 } } },
    { system: { wounds: { max: 12 }, characteristics: { ws: { total: 30 }, bs: { total: 38 } }, armor: { body: 3 } } },
    { system: { wounds: { max: 16 }, characteristics: { ws: { total: 48 }, bs: { total: 32 } }, armor: { body: 5 } } }
  ];

  const easy = evaluateEncounterBalance(party, [
    { count: 2, wounds: 10, ws: 30, bs: 30, ap: 2, tier: 1 }
  ]);
  assert.equal(easy.label, "Лёгкая стычка");
  assert.equal(easy.enemyCount, 2);
  assert.ok(easy.partyScore > 0 && easy.enemyScore > 0 && easy.ratio < 0.65 && easy.tip);

  const even = evaluateEncounterBalance(party, [
    { count: 6, wounds: 10, ws: 30, bs: 30, ap: 2, tier: 1 },
    { count: 1, wounds: 14, ws: 35, bs: 35, ap: 3, tier: 2 }
  ]);
  assert.equal(even.label, "Равный бой");

  const ambush = evaluateEncounterBalance(party, [
    { count: 1, isHorde: true, magnitude: 45, ws: 32, bs: 30, ap: 4 },
    { count: 2, wounds: 18, ws: 44, bs: 40, ap: 5, tier: 3 }
  ]);
  assert.equal(ambush.label, "Опасная засада");
  assert.equal(ambush.tone, "warn");

  const deadly = evaluateEncounterBalance(party, [
    { count: 4, wounds: 25, ws: 48, bs: 47, ap: 8, tier: 4 }
  ]);
  assert.equal(deadly.label, "Смертельная угроза");
  assert.equal(deadly.tone, "danger");

  const exterminatus = evaluateEncounterBalance(party, [
    { count: 8, wounds: 30, ws: 55, bs: 50, ap: 10, tier: 5 }
  ]);
  assert.equal(exterminatus.label, "Экстерминатус");
  assert.equal(exterminatus.tone, "critical");

  // Non-stacking formation grid coordinates
  const coords = buildEncounterSpawnCoords(1000, 1000, 100, 7);
  assert.equal(coords.length, 7);
  const uniq = new Set(coords.map(p => `${p.x},${p.y}`));
  assert.equal(uniq.size, 7, "Every spawned token must occupy a distinct tile");
  assert.deepEqual(buildEncounterSpawnCoords(500, 500, 100, 0), []);

  // EncounterBuilderApp class & GM Screen pill invariants
  assert.ok(!EncounterBuilderApp.DEFAULT_OPTIONS.classes.includes("wh-cog"));
  assert.ok(!EncounterBuilderApp.DEFAULT_OPTIONS.classes.includes("wh-holo"));
  const headHbs = fs.readFileSync(path.join(ROOT, "templates", "apps", "gm-console", "screen-head.hbs"), "utf8");
  assert.match(headHbs, /data-action="launch"\s+data-app="encounterBuilder"/);
  const actionsJs = fs.readFileSync(path.join(ROOT, "module", "apps", "gm-console", "gm-screen-actions.mjs"), "utf8");
  assert.match(actionsJs, /case\s+"encounterBuilder":/);
});
