import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walkCss(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkCss(full, out);
    else if (ent.isFile() && ent.name.endsWith(".css")) out.push(full);
  }
  return out;
}

function stripCssCommentsAndStrings(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") i++;
        i++;
      }
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

test("bespoke Reliquary painted assets: all 11 newly generated WebPs exist on disk and are wired in CSS", () => {
  const expected = [
    ["assets/rogue-trader/ui/handout-parchment.webp", "styles/ui/gm-console.css"],
    ["assets/rogue-trader/ui/handout-slate.webp", "styles/ui/gm-console.css"],
    ["assets/rogue-trader/ui/handout-dossier.webp", "styles/ui/gm-console.css"],
    ["assets/rogue-trader/ui/handout-grimoire.webp", "styles/ui/gm-console.css"],
    ["assets/rogue-trader/sheet/cs-header-daemon-altar.webp", "styles/cog/cog-actors-reliquary.css"],
    ["assets/rogue-trader/ui/rt-armoury-bench-banner.webp", "styles/cog/cog-apps-reliquary.css"],
    ["assets/rogue-trader/sheet/cs-veh-schematic-bg.webp", "styles/cog/cog-actors-reliquary.css"],
    ["assets/rogue-trader/ui/rt-veh-chassis.webp", "styles/cog/cog-actors-reliquary.css"],
    ["assets/rogue-trader/ui/rt-night-noctis-crest.webp", "styles/nightlords.css"],
    ["assets/rogue-trader/ui/rt-haem-coven-crest.webp", "styles/cog/cog-sheet-tabs-reliquary.css"],
    ["assets/rogue-trader/ui/rt-psy-astrolabe-crest.webp", "styles/cog/cog-sheet-tabs-reliquary.css"],
  ];

  for (const [assetRel, cssRel] of expected) {
    const full = path.join(ROOT, assetRel);
    assert.ok(fs.existsSync(full), `Missing bespoke WebP asset: ${assetRel}`);
    assert.ok(fs.statSync(full).size > 2000, `Bespoke WebP asset looks unexpectedly small: ${assetRel}`);
    const base = path.basename(assetRel);
    assert.ok(read(cssRel).includes(base), `${cssRel} must reference ${base}`);
  }
});

test("styles integrity: balanced braces, zero broken url(...) asset paths, zero bad 9-slice constants", () => {
  const cssFiles = walkCss(path.join(ROOT, "styles"));
  const unbalanced = [];
  const brokenUrls = [];
  const badSlices = [];

  for (const file of cssFiles) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    const raw = fs.readFileSync(file, "utf8");
    const stripped = stripCssCommentsAndStrings(raw);

    let depth = 0;
    for (const ch of stripped) {
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth < 0) break;
      }
    }
    if (depth !== 0) unbalanced.push(`${rel} (depth=${depth})`);

    // Check relative & system-absolute url(...) references
    const uncommented = raw.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of uncommented.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)) {
      const ref = m[2].trim();
      if (!ref || ref.startsWith("data:") || ref.startsWith("#") || ref.startsWith("http:") || ref.startsWith("https:")) continue;
      let target;
      if (ref.startsWith("/systems/warhammer-dbc/")) {
        target = path.join(ROOT, ref.slice("/systems/warhammer-dbc/".length).split(/[?#]/)[0]);
      } else if (ref.startsWith("systems/warhammer-dbc/")) {
        target = path.join(ROOT, ref.slice("systems/warhammer-dbc/".length).split(/[?#]/)[0]);
      } else if (ref.startsWith("/")) {
        // Core Foundry asset (e.g. /icons/... or /ui/...) — skip
        continue;
      } else {
        target = path.resolve(path.dirname(file), ref.split(/[?#]/)[0]);
      }
      if (!fs.existsSync(target)) {
        brokenUrls.push(`${rel} -> ${ref}`);
      }
    }

    if (/cs-tab-(?:idle|active)[^;]*18\s+28\s+18\s+28/.test(uncommented)) {
      badSlices.push(`${rel}: stale 18 28 18 28 tab slice`);
    }
    if (/cs-mini-plate[^;]*26\s+42\s+26\s+42/.test(uncommented)) {
      badSlices.push(`${rel}: stale 26 42 26 42 mini-plate slice`);
    }
  }

  assert.deepEqual(unbalanced, [], `Unbalanced CSS braces: ${unbalanced.join("; ")}`);
  assert.deepEqual(brokenUrls, [], `Broken CSS asset URLs: ${brokenUrls.join("; ")}`);
  assert.deepEqual(badSlices, [], `Broken hardcoded 9-slice values: ${badSlices.join("; ")}`);
});

test("typography, 9-slice tokens, button cascade & lazy-CSS foundation invariants hold", () => {
  const rtCss = read("styles/themes/rogue-trader.css");
  assert.match(rtCss, /--rt-chat-btn-slice:\s*30 44 30 44/, "Imperium/base must define --rt-chat-btn-slice");
  assert.match(rtCss, /--rt-chat-btn-slice:\s*38 78 38 78/, "Aeldari must define wide --rt-chat-btn-slice");
  assert.match(rtCss, /--rt-chat-btn-slice:\s*32 72 32 72/, "Drukhari must define wide --rt-chat-btn-slice");
  assert.match(rtCss, /--rt-chat-btn-slice:\s*36 66 36 66/, "Haemonculi must define --rt-chat-btn-slice");
  assert.match(rtCss, /--rt-chat-btn-slice:\s*32 48 32 48/, "Harlequin must define --rt-chat-btn-slice");
  assert.match(rtCss, /--rt-auspex-well-slice:\s*38 44 38 44/, "Base must define --rt-auspex-well-slice");
  assert.match(rtCss, /\.wtm-harlequin\s+\.wtm-sigil::before[\s\S]{0,160}crest-harlequin\.webp/, "Theme switcher must bind bespoke Harlequin heraldic crest");
  assert.match(rtCss, /rt-purity-seal\.webp/, "Setup Welcome must use Reliquary purity seal art");

  const themesCss = read("styles/themes/themes.css");
  assert.match(themesCss, /html\.wh-theme-imperium\s+\.application\.warhammer-dbc\s+\.window-content/, "Imperium theme must be included in .window-content body font rule");
  assert.match(themesCss, /--wf-label:\s*"WH PT Sans Narrow"/, "--wf-label must use dual-weight Cyrillic WH PT Sans Narrow");
  assert.match(themesCss, /--wf-body:\s*"WH (?:Spectral|PT Serif)"/, "--wf-body must use crisp readable serif (WH Spectral / WH PT Serif)");

  const itemSheetJs = read("module/sheets/item-sheet.mjs");
  assert.match(itemSheetJs, /ensureStyle\("shx"\)/, "ItemSheet must lazily load 'shx' CSS for ship component items");

  const vehCss = read("styles/cog/cog-vehicle.css");
  assert.doesNotMatch(vehCss, /@container[\s\S]{0,40}\.vhx-sheet/, "cog-vehicle.css must not use nonexistent .vhx-sheet container selector");
  assert.match(vehCss, /\.wh-cog\.vehicle\s+\.sheet-body/, "cog-vehicle.css must establish container on .wh-cog.vehicle .sheet-body");

  const bootJs = read("module/mechanicum/boot.mjs");
  assert.match(bootJs, /classes:\s*\[[^\]]*"wh-holo"[^\]]*"wh-reflash-dlg-win"/, "Servitor Reflash DialogV2 must include wh-holo Reliquary class");
});

test("sheets, apps, dialogs, Webway, chat & HUD overflow/button/Reliquary fixes stay intact", () => {
  const voxCss = read("styles/cog/cog-chat-vox.css");
  assert.match(voxCss, /\.wh-vx-hero-t\s*\{[\s\S]{0,260}--cs-f-ui/, "Chat Vox hero title must use condensed --cs-f-ui so long Russian words like БДИТЕЛЬНОСТЬ never wrap mid-word");
  assert.match(voxCss, /\.wh-vx-def-row[\s\S]{0,180}minmax\(84px/, "Chat Vox defense buttons must have >=84px track width");

  const dlgCss = read("styles/cog/cog-dialogs-rt.css");
  assert.match(dlgCss, /\.wt-chars[\s\S]{0,200}repeat\(5,\s*minmax\(0,\s*1fr\)\)/, "Test Dialog characteristics grid must use 5-column layout");
  assert.match(dlgCss, /\.wt-diffs[\s\S]{0,200}repeat\(14,\s*minmax\(0,\s*1fr\)\)/, "Test Dialog difficulty grid must preserve symmetric 14-column layout");
  assert.match(read("module/sheets/character/rolls.mjs"), /position:\s*\{\s*width:\s*616/, "Test Dialog must be >=616px wide so all 13 Russian difficulty labels fit without truncation");
  assert.match(dlgCss, /\.wh-reflash-preview\s*\{[\s\S]{0,260}--rt-chat-well-url/, "Servitor Reflash preview must use Reliquary --rt-chat-well-url");

  const wwCss = read("styles/cog/cog-webway.css");
  assert.match(wwCss, /ww-panel-bg\.webp/, "Webway Navigator must wire ww-panel-bg.webp");
  assert.match(wwCss, /ww-card-frame\.webp/, "Webway Navigator must wire ww-card-frame.webp");
  assert.match(wwCss, /\.ww-btn\.is-sm/, "Webway small buttons must have dedicated styling off rt-rail-btn");

  const appsCss = read("styles/cog/cog-apps-reliquary.css");
  assert.match(appsCss, /rt-armoury-bench-banner\.webp/, "Weapon/Armoury Workshop must bind bespoke banner art");
  assert.match(appsCss, /:not\(\.wgx-opt\)/, "Generic Reliquary app button catch-all must exclude .wgx-opt");

  const relCss = read("styles/cog/cog-relations.css");
  assert.doesNotMatch(relCss, /#wh-relations-graph\s+\.window-content\s*\{[^}]*background:\s*transparent\s*!important/, "Relationship Graph must not hide themed Reliquary canvas behind background: transparent !important");
  assert.match(relCss, /--cs-panel-url|--rt-chat-panel-url/, "Relationship Graph must style panels/drawers in Reliquary");

  const chatCss = read("styles/ui/chat.css");
  assert.match(chatCss, /:is\(\.chat-popout,\s*#chat-popout\)\s+\.message:not\(\.wh-vx-msg\)[\s\S]{0,360}--rt-chat-panel-url/, "Non-vox chat cards must use Reliquary --rt-chat-panel-url");
  assert.match(chatCss, /\.wh-wprop-apply-btn\s*\{[\s\S]{0,420}--rt-chat-btn-url/, ".wh-wprop-apply-btn must use forged --rt-chat-btn-url instead of cream button");
  assert.match(chatCss, /\.wh-psy-oppose-btn\s*\{[\s\S]{0,420}--rt-chat-btn-url/, ".wh-psy-oppose-btn must use forged --rt-chat-btn-url");

  const tabsCss = read("styles/cog/cog-sheet-tabs-reliquary.css");
  assert.match(tabsCss, /rt-sororitas-faith\.webp/, "Faith tab must bind bespoke Sororitas faith artwork");
  assert.match(tabsCss, /rt-navigator\.webp/, "Navigator tab must bind bespoke Navigator artwork");
  assert.match(tabsCss, /rt-eldar-aspect\.webp/, "Aspect Warrior tab must bind bespoke Eldar Aspect artwork");

  const actorsCss = read("styles/cog/cog-actors-reliquary.css");
  assert.match(actorsCss, /rt-horde-swarm\.webp/, "Horde sheet header must bind bespoke Horde Swarm artwork");

  const bodyCss = read("styles/cog/cog-body.css");
  assert.match(bodyCss, /\.bcx-loc\s*\{[\s\S]{0,200}max-width:\s*86px/, "Body silhouette callouts must clamp width so labels do not overlap silhouette");
});
