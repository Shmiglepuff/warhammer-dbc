import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  infamyContext,
  painContext,
  deadMightContext,
  standardFateContext,
  STANDARD_FATE_ABILITIES
} from "../module/apps/infamy-points.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("v0.8.29 Sector Map: non-overlapping .sx-top-hud flex container & fast cold-start optimizations", () => {
  const drawer = read("module/apps/sector-drawer.mjs");
  assert.ok(drawer.includes('<div class="sx-top-hud"><div class="sx-top-left"><div class="sx-cartouche"></div><div class="sx-erabar"></div></div><div class="sx-overlays"></div></div>'),
    "sector-drawer.mjs must group cartouche, erabar, and overlays inside .sx-top-hud");
  assert.ok(drawer.split(/\r?\n/).length <= 220, "sector-drawer.mjs must remain <= 220 lines");

  const secRel = read("styles/cog/cog-sector-reliquary.css");
  assert.match(secRel, /#wh-sector \.sx-top-hud\s*\{[\s\S]{0,280}display:\s*flex/i);
  assert.match(secRel, /#wh-sector \.sx-top-hud \.sx-overlays\s*\{[\s\S]{0,280}flex-wrap:\s*wrap/i);
  assert.equal(/backdrop-filter\s*:\s*(?!none)/i.test(secRel), false, "cog-sector-reliquary.css must not use active backdrop-filter");

  const boot = read("module/apps/sector/boot.mjs");
  assert.match(boot, /_scheduleIdlePrefetch/, "sector/boot.mjs must schedule background idle prefetch");
  assert.match(boot, /requestIdleCallback/, "sector/boot.mjs must use requestIdleCallback when available");

  const lazyCss = read("module/helpers/lazy-css.mjs");
  assert.match(lazyCss, /setInterval\(checkImportReady/, "lazy-css.mjs must poll @import readiness instead of risking 2500ms timeout");

  const shaders = read("module/apps/sector/webgl/shaders.mjs");
  assert.match(shaders, /finalizeProgramBatch/, "shaders.mjs must batch shader compilation & linking for ANGLE parallel compilation");

  const holo = read("module/apps/sector/map-hololith.mjs");
  assert.match(holo, /is-holo-booting/, "map-hololith.mjs must defer cold WebGL2 mount by 1 animation frame so drawer reveals immediately");
});

test("v0.8.29 Fate / Infamy / Pain / Dead Might: header-triggered popover menu & Ynnari dual-pool support", () => {
  const std = standardFateContext({
    system: { fate: { value: 3, max: 4 }, conditions: {} },
    items: []
  });
  assert.equal(std.title, "ОЧКИ СУДЬБЫ");
  assert.equal(std.poolKind, "fate");
  assert.equal(std.canBurnFate, true);
  assert.equal(std.ipAbilities.length, STANDARD_FATE_ABILITIES.length);
  assert.ok(std.ipAbilities.every(a => a.available && a.badge === "1 ОС" && a.shortDesc));

  const nullBlocked = standardFateContext({
    system: { fate: { value: 3, max: 4 }, conditions: { nullField: true } },
    items: []
  });
  assert.ok(nullBlocked.ipAbilities.every(a => !a.available && /нуль-поле/i.test(a.reason)));

  const pain = painContext({ system: { fate: { value: 4, max: 6 }, conditions: {} } });
  assert.equal(pain.poolKind, "pain");
  assert.ok(pain.ipAbilities.every(a => a.badge && a.shortDesc));

  const dm = deadMightContext({ system: { deadMight: { value: 5, max: 15 }, conditions: {} } });
  assert.equal(dm.poolKind, "deadMight");
  assert.ok(dm.ipAbilities.every(a => a.badge && a.shortDesc));

  const inf = infamyContext({ type: "character", system: { corruption: { value: 25 }, characteristics: { inf: { total: 45 } } }, items: [] }, "tzeentch", { ip: 3, ipMax: 4, showCounter: false, loyal: false });
  assert.equal(inf.poolKind, "infamy");
  assert.ok(inf.ipAbilities.every(a => a.badge && a.shortDesc));

  const headerHbs = read("templates/actor/parts/header.hbs");
  assert.match(headerHbs, /data-fate-menu-toggle=/, "header.hbs must expose clickable Fate/Pain/Infamy trigger");
  assert.match(headerHbs, /cg-deadmight/, "header.hbs must render dedicated styled Ynnari Dead Might header widget");
  assert.match(headerHbs, /data-fate-menu-toggle="deadMight"/, "header.hbs must bind Ynnari Dead Might trigger");
  assert.match(headerHbs, /data-ability="soulForce"/, "header.hbs must offer quick Power of Souls roll button for Ynnari");

  const charHbs = read("templates/actor/character-sheet.hbs");
  assert.match(charHbs, /class="wh-fate-popover/, "character-sheet.hbs must host Fate/Infamy/Pain/Dead Might inside .wh-fate-popover");
  assert.match(charHbs, /data-fate-tab="deadMight"/, "character-sheet.hbs must support dual Ynnari popover tabs (Dead Might + Fate)");

  const daemonHbs = read("templates/actor/daemon-sheet.hbs");
  assert.match(daemonHbs, /class="wh-fate-popover/, "daemon-sheet.hbs must host Infamy menu inside .wh-fate-popover");
  assert.match(daemonHbs, /wh-fate-pill/, "daemon-sheet.hbs must provide clickable header pill for Infamy Points");
  assert.ok(daemonHbs.split(/\r?\n/).length < 300, "daemon-sheet.hbs must stay < 300 lines");

  const dpHbs = read("templates/actor/demon-prince-sheet.hbs");
  assert.match(dpHbs, /class="wh-fate-popover/, "demon-prince-sheet.hbs must host Infamy menu inside .wh-fate-popover");
  assert.match(dpHbs, /wh-fate-pill/, "demon-prince-sheet.hbs must provide clickable header pill for Infamy Points");

  const actorSheetJs = read("module/sheets/actor-sheet.mjs");
  assert.match(actorSheetJs, /_bindFatePopover/, "actor-sheet.mjs must wire header popover toggle & dismissal");
  assert.match(actorSheetJs, /_cleanupFatePopover/, "actor-sheet.mjs must clean up popover document listeners on close");
});

test("v0.8.29 Custom 7-Theme Reliquary Scrollbars: forged WebP assets & Chromium unlock + Firefox theme variables", () => {
  for (const file of ["rt-scroll-thumb.webp", "rt-scroll-thumb-h.webp", "rt-scroll-track.webp"]) {
    const p = path.join(ROOT, "assets/rogue-trader/ui", file);
    assert.ok(fs.existsSync(p), `Missing forged scrollbar texture: ${file}`);
    assert.ok(fs.statSync(p).size > 100, `Scrollbar texture ${file} must be non-empty`);
  }

  const coreUi = read("styles/themes/core-ui.css");
  assert.match(coreUi, /--color-scrollbar:\s*var\(--cs-rim/, "core-ui.css must override Foundry maroon --color-scrollbar");

  const hwCss = read("styles/themes/cogitator-hardware.css");
  assert.match(hwCss, /@supports\s+selector\(::-webkit-scrollbar\)/, "cogitator-hardware.css must unlock ::-webkit-scrollbar in Chromium 121+/Electron");
  assert.match(hwCss, /::-webkit-scrollbar-button\s*\{[\s\S]{0,80}display:\s*none\s*!important/i, "must hide native Foundry maroon scrollbar arrows");
  assert.match(hwCss, /rt-scroll-thumb\.webp/, "must apply custom forged vertical scrollbar thumb texture");
  assert.match(hwCss, /rt-scroll-thumb-h\.webp/, "must apply custom forged horizontal scrollbar thumb texture");
  assert.match(hwCss, /rt-scroll-track\.webp/, "must apply custom recessed scrollbar track texture");
  for (const theme of ["wh-theme-chaos", "wh-theme-night", "wh-theme-aeldari", "wh-theme-drukhari", "wh-theme-haemonculi", "wh-theme-harlequin"]) {
    assert.ok(hwCss.includes(`html.${theme}`), `cogitator-hardware.css must tint scrollbars for ${theme}`);
  }
});
