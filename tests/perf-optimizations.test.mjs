import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { getTalentFolderMap, getTalentRuMap, getTraitRuMap } from "../module/constants/talent-trait-index.mjs";
import { GEAR_LIBRARY_NAMES } from "../module/constants/gear-localization-names.mjs";
import { GEAR_LIBRARY } from "../module/constants/gear-library.mjs";
import { TOOLS_LIBRARY } from "../module/constants/tools-library.mjs";
import { normalizeGearName, gearNameRu, gearTextRu } from "../module/constants/gear-localization.mjs";
import { SHIP_HULL_CATEGORIES } from "../module/constants/ship-hull-categories.mjs";
import { SHIP_COMPONENTS } from "../module/constants/ship-components.mjs";
import {
  HOT_TEMPLATES,
  DEFERRED_TEMPLATES,
  ITEM_PART_TEMPLATES,
  RARE_ACTOR_TABS
} from "../module/helpers/template-loader.mjs";
import { installFastWindowClose } from "../module/helpers/perf.mjs";
import { NL_ELITES } from "../module/nightlords/elites.mjs";
import { NL } from "../module/constants/nightlords-data.mjs";
import { eliteTalentNames } from "../module/sheets/character/elite-become.mjs";
import { eliteTalents, indexEliteTalents } from "../module/sheets/character/elite-view.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

test("GEAR_LIBRARY_NAMES stays 100% in sync with GEAR_LIBRARY + TOOLS_LIBRARY without eager boot imports", () => {
  const expected = {};
  for (const entry of [...GEAR_LIBRARY, ...TOOLS_LIBRARY]) {
    const parts = String(entry?.name || "").split("/").map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) expected[normalizeGearName(parts[0])] = parts.at(-1);
  }
  assert.deepEqual(GEAR_LIBRARY_NAMES, expected);
  assert.equal(gearNameRu("Lasgun"), "лазган");
  assert.ok(gearTextRu("Good.Q Lasgun with Mono").includes("Хор.К"));
});

test("SHIP_HULL_CATEGORIES stays 100% in sync with SHIP_COMPONENTS without eager boot imports", () => {
  const expected = {};
  for (const c of SHIP_COMPONENTS) {
    if (c.system?.kind !== "hull") continue;
    const cat = Array.isArray(c.folder) ? c.folder[c.folder.length - 1] : null;
    if (!cat) continue;
    (expected[c.name] ??= []);
    if (!expected[c.name].includes(cat)) expected[c.name].push(cat);
  }
  const actualKeys = Object.keys(SHIP_HULL_CATEGORIES).sort();
  const expectedKeys = Object.keys(expected).sort();
  assert.deepEqual(actualKeys, expectedKeys);
  for (const k of expectedKeys) {
    assert.deepEqual([...SHIP_HULL_CATEGORIES[k]].sort(), [...expected[k]].sort(), `Hull category mismatch for ${k}`);
  }
});

test("HOT_TEMPLATES and DEFERRED_TEMPLATES reference only existing .hbs files on disk", () => {
  const all = [
    ...HOT_TEMPLATES,
    ...DEFERRED_TEMPLATES,
    ...Object.values(ITEM_PART_TEMPLATES),
    ...Object.values(RARE_ACTOR_TABS)
  ];
  assert.ok(HOT_TEMPLATES.length <= 15, `Hot template boot batch should stay lean: ${HOT_TEMPLATES.length}`);
  for (const tpl of new Set(all)) {
    const rel = tpl.replace(/^systems\/warhammer-dbc\//, "");
    const abs = path.join(root, rel);
    assert.ok(fs.existsSync(abs), `Missing template file: ${rel}`);
  }
});

test("eager JS boot graph excludes catalog patches (item-patches, new-items, vehicle-patches) and GM seed/libraries", () => {
  const visited = new Set();
  const walk = file => {
    const full = path.resolve(file);
    if (visited.has(full) || !fs.existsSync(full)) return;
    visited.add(full);
    const src = fs.readFileSync(full, "utf8");
    const re = /(?:^|\n)\s*(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["'](\.[^"']+)["']/g;
    let m;
    while ((m = re.exec(src))) walk(path.resolve(path.dirname(full), m[1]));
  };
  walk(path.join(root, "warhammer-dbc.mjs"));
  const rels = new Set([...visited].map(f => path.relative(root, f).replace(/\\/g, "/")));
  for (const heavy of [
    "module/constants/catalog/item-patches.mjs",
    "module/constants/catalog/new-items.mjs",
    "module/constants/catalog/vehicle-patches.mjs",
    "module/constants/catalog/apply-catalog.mjs",
    "module/constants/elite-archetypes.mjs",
    "module/constants/loyalists.mjs",
    "module/constants/talents-library.mjs",
    "module/constants/traits-library.mjs",
    "module/constants/toad-extra.mjs",
    "module/constants/drukhari-factions.mjs",
    "module/constants/aeldari-origins.mjs",
    "module/constants/houserule-diseases.mjs",
    "module/constants/diseases.mjs",
    "module/constants/tech-powers-library.mjs",
    "module/constants/archetypes.mjs",
    "module/seed/libraries.mjs",
    "module/seed/talent-apt-fix.mjs",
    "module/apps/library-browser.mjs"
  ]) {
    assert.ok(!rels.has(heavy), `Heavy module leaked back into eager boot graph: ${heavy}`);
  }
});

test("talent-trait-index stays 100% in sync with TALENT_LIBRARY and TRAIT_LIBRARY without eager boot imports", () => {
  const expectedFolders = new Map(TALENT_LIBRARY.map(t => [String(t.name).toLowerCase(), t.folder || ""]));
  assert.deepEqual([...getTalentFolderMap().entries()], [...expectedFolders.entries()]);

  const toRuMap = lib => new Map(lib.map(entry => {
    const parts = String(entry?.name || "").split("/").map(x => x.trim());
    return parts.length > 1 ? [parts[0].toLowerCase().replace(/\s+/g, " ").trim(), parts.at(-1)] : null;
  }).filter(Boolean));
  assert.deepEqual([...getTalentRuMap().entries()], [...toRuMap(TALENT_LIBRARY).entries()]);
  assert.deepEqual([...getTraitRuMap().entries()], [...toRuMap(TRAIT_LIBRARY).entries()]);
});

test("installFastWindowClose defaults ApplicationV2#close to animate: false while preserving explicit animate: true", () => {
  const prevFoundry = globalThis.foundry;
  const calls = [];
  class MockAppV2 {
    close(options) { calls.push(options); return this; }
  }
  globalThis.foundry = { applications: { api: { ApplicationV2: MockAppV2 } } };
  try {
    installFastWindowClose();
    installFastWindowClose(); // idempotent
    const app = new MockAppV2();
    app.close();
    app.close({ submitted: true });
    app.close({ animate: true });
    assert.deepEqual(calls, [
      { animate: false },
      { submitted: true, animate: false },
      { animate: true }
    ]);
  } finally {
    globalThis.foundry = prevFoundry;
  }
});

test("NL_ELITES stays in sync with NL.elites without importing nightlords-data.mjs", () => {
  assert.equal(NL_ELITES.length, NL.elites.length);
  assert.deepEqual(NL_ELITES.map(e => e.name), NL.elites.map(e => e.name));
  const elitesSrc = fs.readFileSync(path.join(root, "module/nightlords/elites.mjs"), "utf8");
  assert.ok(!/from\s+["'][^"']*nightlords-data\.mjs["']/.test(elitesSrc), "nightlords/elites.mjs must import lightweight nightlords-elites.mjs");
});

test("eliteTalentNames reads pack.index directly without invoking pack.getDocuments()", async () => {
  const prevGame = globalThis.game;
  let getDocsCalls = 0;
  const mockPack = {
    index: new Map([
      ["1", { name: "Swift Attack / Быстрая Атака" }],
      ["2", { name: "Cleave / Рассечение" }]
    ]),
    getDocuments: async () => { getDocsCalls++; return []; }
  };
  globalThis.game = { packs: new Map([["warhammer-dbc.talents", mockPack]]) };
  try {
    const names = await eliteTalentNames();
    assert.equal(getDocsCalls, 0);
    assert.ok(names.has("swift attack"));
    assert.ok(names.has("cleave"));
  } finally {
    globalThis.game = prevGame;
  }
});

test("indexEliteTalents + eliteTalents resolves folder IDs and specialization in O(1)", () => {
  const entry = {
    name: "Атхистаур (Мимик)",
    talents: [["Inline Talent / Встроенный", 1, "Нет", "Текст"]]
  };
  const folderMap = new Map([["f1", { name: "Арлекины — Мимик" }]]);
  const indexRows = [
    { name: "Mime Step / Шаг Мима", folder: "f1", system: { tier: 2, requirement: "A 40", benefit: "Описание" } },
    { name: "Spec Talent / По спец.", folder: null, system: { tier: 3, specialization: "Элитный архетип: Атхистаур (Мимик)", benefit: "Эффект" } },
    { name: "Other / Чужой", folder: "f2", system: { tier: 1, benefit: "Нет" } }
  ];
  const lookup = indexEliteTalents(indexRows, folderMap);
  const owned = new Set(["mime step"]);
  const res = eliteTalents(entry, lookup, owned);
  assert.deepEqual(res.map(t => [t.name, t.tier, t.owned]), [
    ["Inline Talent / Встроенный", 1, false],
    ["Mime Step / Шаг Мима", 2, true],
    ["Spec Talent / По спец.", 3, false]
  ]);
});

test("Chaos pause sigil stays upright (no whpSpin) and cogitator casing does not override ApplicationV2 close transition", () => {
  const uiCss = fs.readFileSync(path.join(root, "styles/themes/ui.css"), "utf8");
  const chaosSigil = uiCss.match(/html\.wh-theme-chaos\s+#pause\s+\.whp-sigil\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(chaosSigil.length > 0, "Expected Chaos pause sigil rule");
  assert.ok(!/whpSpin/.test(chaosSigil), "Chaos pause sigil must not rotate continuously");
  const hwCss = fs.readFileSync(path.join(root, "styles/themes/cogitator-hardware.css"), "utf8");
  const cogRule = hwCss.match(/\.application\.wh-cog\.wh-cog\s*\{[^}]*\}/)?.[0] || "";
  assert.ok(!/transition\s*:/.test(cogRule), ".application.wh-cog.wh-cog must not override Foundry close/minimize transition");
});

test("Background tab reveal animations never freeze at opacity:0 and .wpx-card does not clip WPN-01 badge", () => {
  const motionCss = fs.readFileSync(path.join(root, "styles/cogitator-motion.css"), "utf8");
  assert.match(motionCss, /:not\(\[data-no-enter\]\)/, "Same-tab rerenders must skip whCogTabEnter");
  assert.match(motionCss, /:not\(\.wh-live\):not\(:hover\)\s*:is\(\.tab\.active[\s\S]*?animation:\s*none\s*!important/,
    "Background windows must disable reveal animation instead of pausing it at opacity:0");

  const popCss = fs.readFileSync(path.join(root, "styles/cog/cog-popups.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const wpxCv = popCss.match(/\.wpx-card[\s\S]{0,120}content-visibility\s*:\s*auto/);
  assert.equal(wpxCv, null, ".wpx-card must not use content-visibility:auto (contain:paint clips WPN-01 badge)");
});
