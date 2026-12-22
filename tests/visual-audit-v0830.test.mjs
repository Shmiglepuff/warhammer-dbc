import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { describeAeChange } from "../module/sheets/helpers/active-buffs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.some(ext => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

test("v0.8.30 P0-1: .wh-fate-popover is excluded from grid-area: extra and uses valid fire icons", () => {
  const uiCss = read("styles/themes/ui.css");
  assert.match(uiCss, /:not\(\.wh-fate-popover\)/, "ui.css must exclude .wh-fate-popover from grid-area: extra");

  const relCss = read("styles/cog/cog-sheet-reliquary.css");
  assert.match(relCss, /\.wh-fate-popover\s*\{[\s\S]{0,600}grid-area:\s*auto\s*!important/i,
    "cog-sheet-reliquary.css must explicitly force grid-area: auto !important on .wh-fate-popover");

  const stripHbs = read("templates/actor/parts/infamy-strip.hbs");
  assert.equal(/\bgi-flame\b/.test(stripHbs), false, "infamy-strip.hbs must not reference missing gi-flame icon");
  assert.match(stripHbs, /\bwh-gi gi-fire\b/, "infamy-strip.hbs must use verified gi-fire icon");
});

test("v0.8.30 P0-2 & P0-3: Foundry v14 FontAwesome button guard & Bestiary Forge bf-tab fix", () => {
  const appsCss = read("styles/cog/cog-apps-reliquary.css");
  assert.match(appsCss, /:not\(\.icon\):not\(\[class\*="fa-"\]\)/,
    "cog-apps-reliquary.css must exclude .icon and [class*='fa-'] from button font-family override");
  const bestiaryRtCss = read("styles/cog/cog-bestiary-reliquary.css");
  assert.match(bestiaryRtCss, /\.bf-search\s+input\[type="search"\][\s\S]{0,180}padding-left:\s*30px\s*!important/i,
    "Bestiary Forge search input must reserve 30px left padding for magnifying glass icon");

  const catalogJs = read("module/apps/bestiary/view-catalog.mjs");
  assert.equal(catalogJs.includes('data-action="tab"'), false,
    "Bestiary Forge tabs must not use reserved Foundry v14 data-action='tab'");
  assert.match(catalogJs, /data-action="bf-tab"/, "Bestiary Forge tabs must use data-action='bf-tab'");

  const bestiaryApp = read("module/apps/bestiary/app.mjs");
  assert.match(bestiaryApp, /action === "bf-tab"/, "Bestiary Forge click handler must accept bf-tab");
});

test("v0.8.30 P0-4: Every referenced wh-gi class across templates and modules exists in CSS", () => {
  const definedGi = new Set();
  for (const cssFile of walk(path.join(ROOT, "styles"), [".css"])) {
    const css = fs.readFileSync(cssFile, "utf8");
    for (const m of css.matchAll(/\.(gi-[a-z0-9-]+)\s*\{[^}]*--gi\s*:/g)) definedGi.add(m[1]);
  }
  assert.ok(definedGi.size >= 250, `Expected >=250 defined .gi-* icons, found ${definedGi.size}`);

  const missing = [];
  for (const srcFile of [...walk(path.join(ROOT, "templates"), [".hbs"]), ...walk(path.join(ROOT, "module"), [".mjs"])]) {
    const lines = fs.readFileSync(srcFile, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const m of line.matchAll(/\bwh-gi\s+(gi-[a-z0-9-]+)/g)) {
        if (!definedGi.has(m[1])) missing.push(`${path.relative(ROOT, srcFile)}:${idx + 1} -> ${m[1]}`);
      }
    });
  }
  assert.deepEqual(missing, [], `Found undefined wh-gi classes: ${missing.join(", ")}`);
});

test("v0.8.30 P1: Webway, Sector Map, Daemon Combat, and Vehicle layout fixes", () => {
  const secCss = read("styles/cog/cog-sector-reliquary.css");
  assert.match(secCss, /#wh-sector \.sx-coords\s*\{[\s\S]{0,240}left:\s*50%[\s\S]{0,140}translateX\(-50%\)/i,
    "Sector Map COORD pill must be centered to avoid overlapping the legend");

  const webwayCss = read("styles/cog/cog-webway.css");
  assert.match(webwayCss, /\.ww-stage-hint\s*\{[\s\S]{0,220}bottom:\s*58px/i,
    "Webway bottom stage hint must sit cleanly above the camera controls");

  const tabsCss = read("styles/cog/cog-sheet-tabs-reliquary.css");
  assert.match(tabsCss, /@container\s*\(max-width:\s*900px\)/,
    "Daemon/Character Combat container query must align with 900px breakpoint");

  const vehCss = read("styles/cog/cog-vehicle.css");
  assert.match(vehCss, /\.wh-cog \.vhx-drive\s*\{[\s\S]{0,180}repeat\(5,/i,
    "Vehicle drive row must allocate 1 wide select column + 5 numeric columns");
  assert.match(vehCss, /::-webkit-inner-spin-button/,
    "Vehicle numeric cells must hide native WebKit spin buttons so negative values do not clip");

  const relGraphCss = read("styles/cog/cog-relations.css");
  assert.match(relGraphCss, /\.wh-rel-graph\s+:is\(\.rg-btn,\s*\.rg-ibtn,[\s\S]{0,700}white-space:\s*nowrap\s*!important/i,
    "Relations graph buttons (+ Копия etc.) must stay on a single line");
});

test("v0.8.30 P2: ActiveEffect humanizer handles totalFx / bonusFx / unnaturalFx / armorOnly / wounds.max", () => {
  assert.equal(describeAeChange({ key: "system.characteristics.ag.totalFx", value: "10", mode: 2 }), "Ag +10");
  assert.equal(describeAeChange({ key: "system.characteristics.s.totalFx", value: "-10", mode: 2 }), "S −10");
  assert.equal(describeAeChange({ key: "system.characteristics.t.bonusFx", value: "2", mode: 2 }), "T.b +2");
  assert.equal(describeAeChange({ key: "system.characteristics.ws.unnaturalFx", value: "3", mode: 2 }), "Неест. WS +3");
  assert.equal(describeAeChange({ key: "system.wounds.max", value: "5", mode: 2 }), "Макс. Раны +5");
  assert.equal(describeAeChange({ key: "system.absorption.armorOnly.body", value: "2", mode: 2 }), "AP Корпус +2");

  const headerChrome = read("module/sheets/item/header-chrome.mjs");
  assert.equal(headerChrome.includes('"Макс.A"'), false, "header-chrome.mjs must use 'Макс.Ag' instead of 'Макс.A'");
  assert.match(headerChrome, /"Макс\.Ag"/);
});

test("v0.8.30 Compendium Banners: all 6 custom 40k banners exist and all 25 packs in system.json wire valid banners", () => {
  const expectedBanners = [
    "assets/rogue-trader/banners/pack-arsenal.webp",
    "assets/rogue-trader/banners/pack-advancement.webp",
    "assets/rogue-trader/banners/pack-psyker.webp",
    "assets/rogue-trader/banners/pack-chaos.webp",
    "assets/rogue-trader/banners/pack-machines.webp",
    "assets/rogue-trader/banners/pack-bestiary.webp"
  ];
  for (const rel of expectedBanners) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing compendium banner: ${rel}`);
    assert.ok(fs.statSync(abs).size > 4000, `Compendium banner too small/empty: ${rel}`);
  }

  const manifest = JSON.parse(read("system.json"));
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/, `Invalid semver in system.json: ${manifest.version}`);
  assert.ok(Array.isArray(manifest.packs) && manifest.packs.length >= 25, "system.json must list all 25 compendium packs");
  for (const pack of manifest.packs) {
    assert.ok(typeof pack.banner === "string" && pack.banner.startsWith("systems/warhammer-dbc/assets/rogue-trader/banners/"),
      `Pack '${pack.name}' must define a custom Warhammer DBC banner, got: ${pack.banner}`);
    const rel = pack.banner.replace(/^systems\/warhammer-dbc\//, "");
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Pack '${pack.name}' points to missing banner file: ${rel}`);
  }
});
