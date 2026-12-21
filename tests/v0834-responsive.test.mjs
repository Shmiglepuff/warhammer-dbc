import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  clampWindowPositionToViewport,
  installViewportWindowClamping
} from "../module/helpers/perf.mjs";
import { CHANGELOG_RELEASES } from "../module/constants/changelogs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("clampWindowPositionToViewport fits 1140x940 character sheet beside expanded sidebar on 1280x720", () => {
  const res = clampWindowPositionToViewport(
    { width: 1140, height: 940, left: 70, top: -30 },
    { vw: 1280, vh: 720, sidebarWidth: 300, margin: 16, minWidth: 520, minHeight: 360, preferCanvasArea: true }
  );
  assert.ok(res.width <= 960, `width ${res.width} must fit beside 300px sidebar on 1280px monitor`);
  assert.ok(res.height <= 704, `height ${res.height} must fit inside 720px monitor`);
  assert.ok(res.top >= 4 && res.top + res.height <= 720, `top=${res.top}, height=${res.height} must stay within 720px`);
  assert.ok(res.left >= 6 && res.left + res.width <= 980, `left=${res.left}, width=${res.width} should not cover sidebar`);
});

test("clampWindowPositionToViewport fits 1140x940 character sheet cleanly on 1366x768", () => {
  const res = clampWindowPositionToViewport(
    { width: 1140, height: 940, left: 113, top: 20 },
    { vw: 1366, vh: 768, sidebarWidth: 300, margin: 16, minWidth: 520, minHeight: 360, preferCanvasArea: true }
  );
  assert.ok(res.width <= 1046, `width ${res.width} should fit left of sidebar on 1366px`);
  assert.ok(res.height <= 752, `height ${res.height} must fit inside 768px`);
  assert.ok(res.top >= 4 && res.top + res.height <= 768);
});

test("clampWindowPositionToViewport keeps full desktop dimensions untouched on 1920x1080", () => {
  const res = clampWindowPositionToViewport(
    { width: 1140, height: 940, left: 390, top: 70 },
    { vw: 1920, vh: 1080, sidebarWidth: 300, margin: 16, minWidth: 520, minHeight: 360, preferCanvasArea: true }
  );
  assert.equal(res.width, 1140);
  assert.equal(res.height, 940);
  assert.equal(res.left, 390);
  assert.equal(res.top, 70);
});

test("clampWindowPositionToViewport rescues off-screen titlebars while allowing manual drag across sidebar", () => {
  const dragged = clampWindowPositionToViewport(
    { width: 900, height: 640, left: 420, top: 900 },
    { vw: 1280, vh: 720, sidebarWidth: 300, margin: 16, preferCanvasArea: false }
  );
  assert.equal(dragged.left, 420, "manual drag past sidebar stays allowed");
  assert.ok(dragged.top <= 720 - 44, "titlebar cannot disappear below bottom of screen");

  const topNeg = clampWindowPositionToViewport(
    { width: 600, height: 480, left: 100, top: -120 },
    { vw: 1280, vh: 720, preferCanvasArea: false }
  );
  assert.equal(topNeg.top, 4, "titlebar cannot disappear above top edge");
});

test("installViewportWindowClamping patches ApplicationV2._updatePosition idempotently and skips fixed Foundry chrome", () => {
  const prevFoundry = globalThis.foundry;
  const prevW = globalThis.innerWidth;
  const prevH = globalThis.innerHeight;
  try {
    class MockAppV2 {
      constructor(id, options = {}) {
        this.id = id;
        this.options = options;
      }
      _updatePosition(pos) {
        return { ...pos };
      }
    }
    globalThis.foundry = { applications: { api: { ApplicationV2: MockAppV2 } } };
    globalThis.innerWidth = 1280;
    globalThis.innerHeight = 720;

    installViewportWindowClamping();
    const patchedFn = MockAppV2.prototype._updatePosition;
    installViewportWindowClamping();
    assert.equal(MockAppV2.prototype._updatePosition, patchedFn, "patch must be idempotent");

    const sheet = new MockAppV2("actor-sheet-1", { window: { frame: true }, classes: ["warhammer-dbc"] });
    const clamped = sheet._updatePosition({ width: 1140, height: 940, left: 60, top: -20 });
    assert.ok(clamped.width <= 1264);
    assert.ok(clamped.height <= 704);
    assert.ok(clamped.top >= 4);

    const sidebar = new MockAppV2("sidebar", { window: { frame: true } });
    const sbPos = sidebar._updatePosition({ width: 300, height: 1080, left: 980, top: 0 });
    assert.equal(sbPos.height, 1080, "fixed Foundry sidebar must not be clamped");

    const frameless = new MockAppV2("custom-hud", { window: { frame: false } });
    const flPos = frameless._updatePosition({ width: 1500, height: 900, left: 0, top: 0 });
    assert.equal(flPos.width, 1500, "frameless apps must not be clamped");
  } finally {
    globalThis.foundry = prevFoundry;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
});

test("Core hardware CSS enforces global dvw/dvh viewport bounds and compact term bar on short viewports", () => {
  const hw = read("styles/themes/cogitator-hardware.css");
  assert.match(hw, /max-inline-size:\s*calc\(100dvw\s*-\s*12px\)/);
  assert.match(hw, /max-block-size:\s*calc\(100dvh\s*-\s*12px\)/);
  assert.match(hw, /@media\s*\(max-height:\s*800px\)/);
});

test("Character, Ship and secondary actor sheets have container queries and compact short-viewport mode", () => {
  const sheetCss = read("styles/cog/cog-sheet-reliquary.css");
  assert.match(sheetCss, /@container\s*\(max-width:\s*980px\)/);
  assert.match(sheetCss, /@container\s*\(max-width:\s*820px\)/, "compact single-row 10-card stats on medium/small sheets");
  assert.match(sheetCss, /@container\s*\(max-width:\s*700px\)/);
  assert.match(sheetCss, /\.stx-skills\s+\.skills-grid/, "skills grid selector bug must remain fixed");
  assert.match(sheetCss, /@container\s*\(max-width:\s*720px\)/);
  assert.match(sheetCss, /@container\s*\(max-width:\s*580px\)\s*\{[^}]*\.stx-chars[^}]*repeat\(5,\s*minmax\(0,\s*96px\)\)/s, "5-col wrap must only activate <=580px body width and cap card width to preserve portrait shield proportions");
  assert.doesNotMatch(sheetCss, /@container\s*\(max-width:\s*980px\)\s*\{[^}]*\.stx-chars/s, ".stx-chars must never prematurely wrap to 5x2 inside 980px query");
  assert.match(sheetCss, /@media\s*\(max-height:\s*800px\)/);

  const actorsCss = read("styles/cog/cog-actors-reliquary.css");
  assert.match(actorsCss, /container-type:\s*inline-size/);
  assert.match(actorsCss, /@container\s*\(max-width:\s*860px\)/);
  assert.match(actorsCss, /@media\s*\(max-height:\s*800px\)/);

  const shipCss = read("styles/cog/cog-ship-reliquary.css");
  assert.match(shipCss, /@container\s*\(max-width:\s*960px\)/);
  assert.match(shipCss, /@media\s*\(max-height:\s*800px\)/);
});

test("Trade 3.0, CharGen, GM Screen, Bestiary, Settings Hub, Scene Nexus and Environment use container-query reflow", () => {
  const files = [
    ["styles/cog/cog-trade.css", /@container\s*\(max-width:\s*1120px\)/, /@container\s*\(max-width:\s*740px\)/],
    ["styles/cog/cog-chargen.css", /@container\s*\(max-width:\s*1060px\)/, /@container\s*\(max-width:\s*780px\)/],
    ["styles/ui/gm-console.css", /@container\s*\(max-width:\s*960px\)/, /@container\s*\(max-width:\s*680px\)/],
    ["styles/ui/bestiary.css", /@container\s*\(max-width:\s*1080px\)/, /@container\s*\(max-width:\s*820px\)/],
    ["styles/ui/system-settings.css", /@container\s*\(max-width:\s*860px\)/, /@container\s*\(max-width:\s*660px\)/],
    ["styles/ui/scene-nexus.css", /@container\s*\(max-width:\s*860px\)/, /@container\s*\(max-width:\s*680px\)/],
    ["styles/ui/environment.css", /@container\s*\(max-width:\s*640px\)/, /@media\s*\(max-width:\s*1380px\)/]
  ];
  for (const [rel, re1, re2] of files) {
    const css = read(rel);
    assert.match(css, /container-type:\s*inline-size/, `${rel} must define container-type: inline-size`);
    assert.match(css, re1, `${rel} missing first responsive breakpoint`);
    assert.match(css, re2, `${rel} missing second responsive breakpoint`);
  }
});

test("Scene Dock, HUD, Sector Map and Webway compact cleanly for 1366x768 and 1280x720", () => {
  const navCss = read("styles/cog/cog-nav.css");
  assert.match(navCss, /@media\s*\(max-width:\s*1380px\),\s*\(max-height:\s*780px\)/);
  assert.match(navCss, /max-height:\s*calc\(100dvh\s*-\s*130px\)/);

  const hudCss = read("styles/cog/cog-hud.css");
  assert.match(hudCss, /@media\s*\(max-width:\s*1380px\),\s*\(max-height:\s*800px\)/);
  assert.match(hudCss, /@media\s*\(max-width:\s*1220px\),\s*\(max-height:\s*730px\)/);

  const secCss = read("styles/cog/cog-sector-reliquary.css");
  assert.match(secCss, /@media\s*\(max-width:\s*1366px\)/);

  const webCss = read("styles/cog/cog-webway.css");
  assert.match(webCss, /@media\s*\(max-width:\s*1366px\)/);
});

test("Hardcoded oversized desktop minWidth/minHeight floors are removed from JS apps", () => {
  const shipJs = read("module/sheets/ship-sheet.mjs");
  assert.doesNotMatch(shipJs, /Math\.max\(\s*1060\b/);
  assert.doesNotMatch(shipJs, /Math\.max\(\s*740\b/);

  const nexusJs = read("module/apps/nexus/app.mjs");
  assert.doesNotMatch(nexusJs, /minWidth:\s*920/);

  const bestiaryJs = read("module/apps/bestiary/app.mjs");
  assert.doesNotMatch(bestiaryJs, /Math\.max\(\s*880\b/);
});

test("v0.8.34 manifest version and changelog entry are aligned", () => {
  const manifest = JSON.parse(read("system.json"));
  assert.match(manifest.version, /^(?:0\.8\.(?:3[4-9]|[4-9]\d|\d{3,})|0\.(?:9|[1-9]\d+)\.\d+|[1-9]\d*\.\d+\.\d+)$/);
  const r34 = CHANGELOG_RELEASES.find(r => r.version === "0.8.34");
  assert.ok(r34, "0.8.34 changelog entry must be present");
  assert.ok(r34.sections?.length >= 3);
});
