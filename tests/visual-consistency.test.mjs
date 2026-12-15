import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walkCss(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkCss(full, out);
    else if (ent.isFile() && ent.name.endsWith(".css")) out.push(full);
  }
  return out;
}

test("visual unification: automation.css avoids ID-specificity bomb and styles .wh-sel-popup in Reliquary", () => {
  const css = read("styles/automation.css");
  assert.doesNotMatch(css, /:is\([^)]*#wh-hud[^)]*\)\s*select\b/, "automation.css must use :where(...) instead of :is(...#wh-hud...) on select");
  assert.match(css, /:where\([^)]*\.warhammer-dbc[^)]*\)\s*select\s*\{/, "automation.css should scope base select with zero-specificity :where(...)");
  const popupIdx = css.indexOf(".wh-sel-popup {");
  assert.ok(popupIdx !== -1, ".wh-sel-popup { rule must exist");
  const popupBlock = css.slice(popupIdx, popupIdx + 1200);
  assert.match(popupBlock, /--cs-f-ui/, ".wh-sel-popup must use --cs-f-ui");
  assert.doesNotMatch(popupBlock, /Bahnschrift|Segoe UI/i, ".wh-sel-popup must not hardcode legacy Bahnschrift/Segoe UI fonts");
});

test("visual unification: cogitator-hardware.css scopes Imperium color modes so they never leak into Chaos or Night Lords", () => {
  const css = read("styles/themes/cogitator-hardware.css");
  const leakedMode = /(?:^|[\r\n,])\s*html\.wh-mode-(?:amber|cyan|darkgreen|crimson|violet|pink|blue|white|red|yellow|contrast)\b/;
  assert.doesNotMatch(css, leakedMode, "Color wh-mode-* rules in cogitator-hardware.css must be scoped to html.wh-theme-imperium.wh-mode-*");
  assert.match(css, /html\.wh-theme-imperium\.wh-mode-amber\b/, "Imperium amber mode must remain scoped under html.wh-theme-imperium");
});

test("visual unification: Reliquary <select> chevrons stay visible in sheets, dialogs, apps, and cogitator studio", () => {
  const sheetCss = read("styles/cog/cog-sheet-reliquary.css");
  assert.match(sheetCss, /--cs-chevron-url:\s*url\("data:image\/svg\+xml,/, "cog-sheet-reliquary.css must define --cs-chevron-url");
  assert.doesNotMatch(sheetCss, /:is\(\s*input\[type="text"\][^)]*,\s*select\s*,[^)]*textarea\s*\):not\(\.cg-name\)/, "Sheet input fill rule must not include select (specificity would override chevron)");
  assert.match(sheetCss, /html\.wh-theme-imperium\.wh-mode-amber[\s\S]{0,600}--cs-tab-act-flt:\s*sepia\(/, "Imperium amber active tab filter must stay warm amber");

  const dlgCss = read("styles/cog/cog-dialogs-rt.css");
  assert.doesNotMatch(dlgCss, /:is\(input\[type="text"\][^)]*,\s*select,\s*textarea\):not\(#skill-modifier\)/, "Dialog input fill rule must not include select (ID specificity in :not(#skill-modifier) would override chevron)");
  assert.match(dlgCss, /\.window-content\s+select\s*\{[\s\S]*?border-image-slice:\s*40\s+50\s+40\s+50\s*!important;[\s\S]*?var\(--cs-chevron-url/, "Dialog select must omit border-image fill and render var(--cs-chevron-url)");
  assert.match(dlgCss, /:not\([^)]*\.wh-atk3-dialog[^)]*\)\s+:is\(\.form-footer,\s*\.dialog-buttons\)/, "Dialog footer flex override must exempt .wh-atk3-dialog");

  const cogCss = read("styles/cog/cog-cogitator-reliquary.css");
  assert.match(cogCss, /\.cge-studio\s+select[\s\S]{0,400}background-color:/, ".cge-studio select must use background-color instead of shorthand background");
});

test("visual unification: Demon Prince, Settings Hub, Scene Nexus, Chat & DialogV2.confirm contracts hold", () => {
  const dpJs = read("module/sheets/demon-prince-sheet.mjs");
  assert.match(dpJs, /classes:\s*\[[^\]]*"wh-holo"/, "DemonPrinceSheet must include wh-holo class");

  const settingsCss = read("styles/ui/system-settings.css");
  assert.match(settingsCss, /#wh-settings-hub\.wh-settings-hub\s+\.window-content\s+button\s*\{/, "system-settings.css must scope button reset to .window-content so .window-header medallions stay intact");

  const nexusCss = read("styles/cog/cog-scene-nexus.css");
  assert.doesNotMatch(nexusCss, /--rt-rail-btn-active-url/, "cog-scene-nexus.css must use --rt-rail-btn-act-url (no typo)");
  assert.match(nexusCss, /--rt-rail-btn-act-url/, "cog-scene-nexus.css must reference --rt-rail-btn-act-url");
  assert.match(nexusCss, /var\(--cs-canvas-url,/, "cog-scene-nexus.css must bind theme canvas via var(--cs-canvas-url, ...)");

  const chatEnhance = read("module/helpers/chat-enhance.mjs");
  assert.match(chatEnhance, /wh-warp-card/, "chat-enhance.mjs must guard .wh-warp-card against double upgrade");
  assert.match(chatEnhance, /gmc-card/, "chat-enhance.mjs must guard .gmc-card against double upgrade");

  const cardsMisc = read("module/helpers/chat-enhance/cards-misc.mjs");
  assert.match(cardsMisc, /gmc-card-body/, "cards-misc.mjs must not fold .gmc-card-body into details");
  assert.match(cardsMisc, /wh-vx-well/, "cards-misc.mjs must not fold .wh-vx-well into details");

  const chatCss = read("styles/ui/chat.css");
  assert.doesNotMatch(chatCss, /\.wh-dodge-disabled\s*\{[^}]*#f0f0f0/i, ".wh-dodge-disabled must not leak light #f0f0f0 background");
  assert.match(chatCss, /\.wh-fate-context-menu\s*\{[\s\S]*?--rt-chat-panel-url/, ".wh-fate-context-menu must use Reliquary 9-slice panel");

  for (const rel of [
    "module/apps/settings/actions-world.mjs",
    "module/apps/settings/wire.mjs",
    "module/seed/runner.mjs",
    "module/sheets/v2/legacy-sheet.mjs",
  ]) {
    const src = read(rel);
    const confirms = [...src.matchAll(/DialogV2\.confirm\s*\(\s*\{([\s\S]{0,600}?)\}\s*\)/g)];
    assert.ok(confirms.length > 0, `${rel} expected DialogV2.confirm call(s)`);
    for (const m of confirms) {
      assert.match(m[1], /classes:\s*\[[^\]]*["']wh-holo["']/, `${rel} DialogV2.confirm must include "wh-holo" class`);
    }
  }
});

test("visual unification: zero backdrop-filter regressions across entire styles/ directory", () => {
  const files = walkCss(path.join(ROOT, "styles"));
  const hits = [];
  for (const f of files) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const txt = fs.readFileSync(f, "utf8");
    const stripped = txt.replace(/\/\*[\s\S]*?\*\//g, "");
    if (/backdrop-filter\s*:[ \t]*(?!none\b)[^\s;]/i.test(stripped)) hits.push(rel);
  }
  assert.deepEqual(hits, [], `Unexpected backdrop-filter in: ${hits.join(", ")}`);
});
