import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  LAZY_CSS_BUNDLES,
  LAZY_THEME_IDS,
  splitTopLevelCss,
  detectSingleThemeRule,
  rewriteLazyChunkImports
} from "../tools/build-release.mjs";
import { PRE_CORE_BUNDLES } from "../module/helpers/lazy-css.mjs";
import { CHANGELOG_RELEASES } from "../module/constants/changelogs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("v0.8.33 JS runtime freeze eliminations (smooth-thumbs, gi, chat-enhance, scroll-keeper, themes, trade sync)", () => {
  const thumbs = read("module/ui/smooth-thumbs.mjs");
  assert.match(thumbs, /_pendingRoots/, "smooth-thumbs must coalesce MutationObserver roots instead of synchronous querySelectorAll");
  assert.match(thumbs, /createImageBitmap/, "smooth-thumbs must prefer off-main-thread createImageBitmap resize");
  assert.match(thumbs, /OffscreenCanvas/, "smooth-thumbs must prefer OffscreenCanvas.convertToBlob");
  assert.match(thumbs, /requestIdleCallback/, "smooth-thumbs must flush queued images in idle slices");
  assert.match(thumbs, /wh-dragging/, "smooth-thumbs must pause work during window drags");

  const gi = read("module/helpers/gi.mjs");
  assert.match(gi, /getElementsByTagName\(["']i["']\)/, "gi.mjs faIconize must use O(1) getElementsByTagName('i')");
  assert.match(gi, /performance\.now\(\)/, "gi.mjs flushQueue must time-slice work to avoid Long Tasks");

  const chat = read("module/helpers/chat-enhance.mjs");
  assert.match(chat, /SPECIAL_CARD_SEL/, "chat-enhance must consolidate specialized card queries into a single pass");
  assert.match(chat, /message\.flavor/, "chat-enhance must inspect message.flavor/content without DOM innerHTML serialization");

  const scroll = read("module/helpers/scroll-keeper.mjs");
  assert.match(scroll, /settled/, "scroll-keeper must skip redundant follow-up rAF when scroll already settled");

  const themes = read("module/ui/themes.mjs");
  assert.match(themes, /syncThemeStylesheets/, "themes.mjs must load active lazy theme stylesheet and disable inactive themes");
  assert.match(themes, /setStyleEnabled/, "themes.mjs must toggle inactive lazy theme links via setStyleEnabled");
  assert.match(themes, /_cachedClicks/, "themes.mjs must cache uiClicks setting to avoid game.settings.get on every click");

  const uiBoot = read("module/boot/ui.mjs");
  assert.match(uiBoot, /_deferReady/, "boot/ui.mjs must stagger non-urgent ready tasks into idle slots");

  const tradeEx = read("module/apps/trade-exchange.mjs");
  assert.match(tradeEx, /_scheduleSyncRender/, "trade-exchange.mjs must coalesce burst world/wallet sync renders via rAF");
});

test("v0.8.33 CSS lazy theme & secondary sheet splitting + rewriteLazyChunkImports unit checks", () => {
  assert.deepEqual([...LAZY_THEME_IDS], ["chaos", "night", "aeldari", "drukhari", "haemonculi", "harlequin", "necron"]);
  for (const key of ["item", "actors-extra", "scene-nexus", "ship-hud", "vehicle-hud"]) {
    assert.ok(Array.isArray(LAZY_CSS_BUNDLES[key]) && LAZY_CSS_BUNDLES[key].length > 0, `Missing lazy CSS bundle '${key}'`);
  }
  assert.ok(PRE_CORE_BUNDLES.has("ship-hud"), "PRE_CORE_BUNDLES must include ship-hud");
  assert.ok(PRE_CORE_BUNDLES.has("vehicle-hud"), "PRE_CORE_BUNDLES must include vehicle-hud");

  // splitTopLevelCss + detectSingleThemeRule accuracy
  const sampleCss = [
    ".shared { color: red; }",
    "html.wh-theme-chaos .btn, html.wh-theme-chaos .tag { color: gold; }",
    "html:is(.wh-theme-chaos, .wh-theme-night) .shared-dark { opacity: 1; }",
    "html.wh-theme-aeldari .pane { display: grid; }",
    "@media (max-width: 900px) { html.wh-theme-aeldari .pane { display: block; } }"
  ].join("\n");
  const blocks = splitTopLevelCss(sampleCss);
  assert.equal(blocks.length, 5);
  assert.equal(detectSingleThemeRule(blocks[0]), null);
  assert.equal(detectSingleThemeRule(blocks[1]), "chaos");
  assert.equal(detectSingleThemeRule(blocks[2]), null, "Multi-theme rule must stay in core CSS");
  assert.equal(detectSingleThemeRule(blocks[3]), "aeldari");
  assert.equal(detectSingleThemeRule(blocks[4]), null, "At-rules (@media/@keyframes) must stay safely in core CSS");

  // rewriteLazyChunkImports consolidates eager named + side-effect imports and preserves lazy imports
  const aliasMap = new Map([
    ["chunk-AAA.mjs", { idx: 0, exportMap: new Map([["a", "e0_a"], ["B", "e0_B"]]) }],
    ["chunk-BBB.mjs", { idx: 1, exportMap: new Map([["c", "e1_c"]]) }]
  ]);
  const src = 'import{a as localA,B}from"./chunk-AAA.mjs";import"./chunk-BBB.mjs";import{x}from"./lazy-other.mjs";console.log(localA,B,x);';
  const out = rewriteLazyChunkImports(src, aliasMap, "./core-DEAD1234.mjs");
  assert.equal(
    out,
    'import{e0_a as localA,e0_B as B}from"./core-DEAD1234.mjs";import{x}from"./lazy-other.mjs";console.log(localA,B,x);'
  );
  // Side-effect-only eager import collapses to a single core import
  const srcSideOnly = 'import"./chunk-AAA.mjs";import"./chunk-BBB.mjs";export const z=1;';
  assert.equal(
    rewriteLazyChunkImports(srcSideOnly, aliasMap, "./core-DEAD1234.mjs"),
    'import"./core-DEAD1234.mjs";export const z=1;'
  );
});

test("v0.8.33 zero infinite repainting @keyframes in core CSS", () => {
  const lazyFiles = new Set(Object.values(LAZY_CSS_BUNDLES).flat());
  const entryCss = read("styles/warhammer-dbc.css");
  const imported = [...entryCss.matchAll(/@import\s+url\(["']\.\/([^"']+)["']\)/g)].map(m => m[1]);
  const coreFiles = imported.filter(rel => !lazyFiles.has(rel));

  const keyframes = new Map();
  const infiniteUsed = new Set();
  for (const rel of coreFiles) {
    const css = read(path.join("styles", rel)).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/@keyframes\s+([A-Za-z0-9_-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      keyframes.set(m[1], { file: rel, body: m[2] });
    }
  }
  for (const rel of coreFiles) {
    const css = read(path.join("styles", rel)).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/animation\s*:[^;{}]*infinite[^;{}]*/g)) {
      for (const name of keyframes.keys()) {
        if (new RegExp(`\\b${name}\\b`).test(m[0])) infiniteUsed.add(name);
      }
    }
  }

  const repaintPropRe = /\b(box-shadow|text-shadow|filter|background-position)\s*:/;
  const offenders = [];
  for (const name of infiniteUsed) {
    const info = keyframes.get(name);
    if (info && repaintPropRe.test(info.body)) {
      offenders.push(`${name} (${info.file})`);
    }
  }
  assert.deepEqual(offenders, [], `Infinite core @keyframes must be GPU-composited (no box-shadow/text-shadow/filter/background-position): ${offenders.join(", ")}`);
});

test("v0.8.33 eager JS boot graph excludes lazy-split mixins, psy-dialog, custom elites, and Trade 3.0 barter/contracts", () => {
  const visited = new Set();
  const walk = (file) => {
    const full = path.resolve(file);
    if (visited.has(full) || !fs.existsSync(full)) return;
    visited.add(full);
    const src = fs.readFileSync(full, "utf8");
    const re = /(?:^|\n)\s*(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["'](\.[^"']+)["']/g;
    let m;
    while ((m = re.exec(src))) walk(path.resolve(path.dirname(full), m[1]));
  };
  walk(path.join(ROOT, "warhammer-dbc.mjs"));
  const rels = new Set([...visited].map(f => path.relative(ROOT, f).replace(/\\/g, "/")));

  for (const lazyMod of [
    "module/sheets/character/elite-become.mjs",
    "module/sheets/character/sanity.mjs",
    "module/sheets/character/psy-dialog.mjs",
    "module/sheets/character/mutations.mjs",
    "module/sheets/character/healing.mjs",
    "module/sheets/character/drugs.mjs",
    "module/sheets/character/dialogs.mjs",
    "module/sheets/character/fatigue.mjs",
    "module/sheets/character/powers.mjs",
    "module/sheets/character/possession.mjs",
    "module/automation/rules/elite-gear.mjs",
    "module/constants/elites/zagonshchik.mjs",
    "module/constants/elites/cold-trader.mjs",
    "module/constants/fear-tables.mjs",
    "module/constants/trade-barter.mjs",
    "module/apps/trade/contracts-ui.mjs",
    "module/apps/trade-market-editor.mjs",
    "module/constants/ship-cargo-catalog.mjs"
  ]) {
    assert.ok(!rels.has(lazyMod), `Lazy-split module leaked back into eager boot graph: ${lazyMod}`);
  }
});

test("v0.8.33 manifest version and changelog entries (0.8.33 + friend 0.8.32) are aligned", () => {
  const manifest = JSON.parse(read("system.json"));
  assert.match(manifest.version, /^(?:0\.8\.(?:3[3-9]|[4-9]\d|\d{3,})|0\.(?:9|[1-9]\d+)\.\d+|[1-9]\d*\.\d+\.\d+)$/);
  const r33 = CHANGELOG_RELEASES.find(r => r.version === "0.8.33");
  const r32 = CHANGELOG_RELEASES.find(r => r.version === "0.8.32");
  assert.ok(r33, "0.8.33 changelog entry must be present");
  assert.ok(r32, "0.8.32 changelog entry must be present");
  assert.ok(r33.sections?.length >= 3);
});
