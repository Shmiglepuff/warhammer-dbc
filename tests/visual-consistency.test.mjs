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
  const sheetCss = read("styles/cog/cog-reliquary-tokens.css") + "\n" + read("styles/cog/cog-sheet-reliquary.css");
  assert.match(sheetCss, /--cs-chevron-url:\s*url\("data:image\/svg\+xml,/, "Reliquary tokens CSS must define --cs-chevron-url");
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

test("visual unification: Imperium wh-mode-* never leaks into Chaos/Night Lords in HUD, Ship, or Select Skin", () => {
  const leakedMode = /(?:^|[\r\n,])\s*html\.wh-mode-(?:amber|cyan|darkgreen|crimson|violet|pink|blue|white|red|yellow|contrast|magenta|indigo|teal|orange)\b/;
  for (const rel of [
    "styles/cog/cog-hud.css",
    "styles/cog/cog-ship-hud.css",
    "styles/cog/cog-ship-reliquary.css"
  ]) {
    const css = read(rel);
    assert.doesNotMatch(css, leakedMode, `${rel} must scope every wh-mode-* rule under html.wh-theme-imperium`);
  }
  const selTheme = read("module/ui/select-skin-theme.mjs");
  assert.match(selTheme, /const isImperium\s*=/, "select-skin-theme.mjs must gate screen-mode popup overrides to Imperium");
});

test("visual unification: sheet catch-alls use :where() so active toggles, medallions, textareas & chips stay intact", () => {
  const sheetCss = read("styles/cog/cog-reliquary-tokens.css") + "\n" + read("styles/cog/cog-sheet-reliquary.css");
  assert.match(sheetCss, /\.window-content\s+:where\(\s*input\[type="text"\]/, "Character sheet input catch-all must use :where()");
  assert.match(sheetCss, /\.window-content\s+:where\(\s*button:not\(/, "Character sheet button catch-all must use :where()");
  assert.match(sheetCss, /html\.wh-theme-chaos\s*\{[^}]*--cs-chevron-url:/, "Chaos theme must define bronze --cs-chevron-url");
  assert.doesNotMatch(sheetCss, /\.nlt-row-card,\s*\.nlt-vision,\s*\.nlt-stage/, "Mini-plate catch-all must not clobber Night Lords tab cards/stages");

  const shipCss = read("styles/cog/cog-ship-reliquary.css");
  assert.match(shipCss, /\.window-content\s+:where\(\s*input\[type="text"\]/, "Ship sheet input catch-all must use :where()");

  const itemCss = read("styles/cog/cog-item-reliquary.css");
  assert.match(itemCss, /\.ix\s+:where\(input\[type="text"\]/, "Item sheet input catch-all must use :where()");
  assert.match(itemCss, /\.ix\s+:where\(button:not\(/, "Item sheet button catch-all must use :where()");
  assert.match(itemCss, /--cog-phos-hi:\s*var\(--cs-ink-hi\)/, "Item sheet skin bridge must remap --cog-phos-hi");

  const popupsCss = read("styles/cog/cog-popups.css");
  assert.doesNotMatch(popupsCss, /:is\([^)]*#sidebar[^)]*\)\s*select\b/, "cog-popups.css must use :where() instead of ID-specificity :is(...#sidebar...) on select");
});

test("visual unification: Foundry core windows, sidebar-popouts, Esc #menu, Chat ProseMirror, Action Wheel, SeedMenu & SVGs stay Reliquary", () => {
  const appsCss = read("styles/cog/cog-apps-reliquary.css");
  assert.match(appsCss, /\.application\.sidebar-popout:not\(\.minimized\)[\s\S]{0,160}calc\(var\(--sidebar-width/, "All .sidebar-popout windows must compensate 12px Reliquary border");
  assert.match(appsCss, /html body #menu\s*\{/, "Foundry Esc main menu (#menu) must be styled in Reliquary");
  assert.match(read("styles/cog/cog-chat-vox.css"), /:is\(\.chat-popout,\s*#chat-popout\)\s+\.chat-message\.wh-vx-msg/, "#chat-popout must inherit dark Reliquary message cards");
  assert.match(read("styles/ui/chat.css"), /:is\(\.chat-popout,\s*#chat-popout\)\s+\.message:not\(\.wh-vx-msg\)/, "#chat-popout must inherit dark non-vox message styling");

  const chatCss = read("styles/cog/cog-chat-vox.css");
  assert.match(chatCss, /#chat-popout #chat-message menu button/, "ProseMirror toolbar buttons in #chat-popout must be styled in Reliquary");
  assert.match(chatCss, /#chat-popout \.wh-dice-tray button\.wh-dt-keep\.on/, "Dice tray active KH/KL button must have distinct Reliquary highlight");

  const awCss = read("styles/ui/action-wheel.css");
  assert.doesNotMatch(awCss, /var\(--aw-(?:rim|accent)-rgb\)/, "action-wheel.css must use color-mix() instead of undefined --aw-*-rgb tokens");

  const tabsCss = read("styles/cog/cog-sheet-tabs-reliquary.css");
  assert.match(tabsCss, /\.sig-engine-card[\s\S]{0,280}--rt-chat-panel-slice/, "Loyalist engine cards must use --rt-chat-panel-slice for Chaos compatibility");

  const envCss = read("styles/ui/environment.css");
  assert.match(envCss, /border-image-width:\s*min\(var\(--rt-chat-panel-biw/, "#wh-env-widget must clamp --rt-chat-panel-biw");

  const dlgCss = read("styles/cog/cog-dialogs-rt.css");
  assert.match(dlgCss, /\.wh-seed-menu\s+:is\(\.form-footer,\s*\.dialog-buttons\)[\s\S]{0,160}grid-template-columns:\s*repeat\(2/, "SeedMenu must lay out its 4 footer buttons in a 2x2 grid");

  const shipConst = read("module/sheets/ship/constants.mjs");
  assert.doesNotMatch(shipConst, /#4dffa6/i, "Ship SVG chat icons must use currentColor instead of hardcoded #4dffa6");

  const cgCss = read("styles/cog/cog-chargen.css");
  assert.doesNotMatch(cgCss, /\.cg-portrait img[^}]*hue-rotate\(70deg\)/, "Chargen portrait must not tint green with hue-rotate(70deg)");
});

test("xenos & coven themes: Aeldari, Drukhari & Haemonculi are fully wired across JS, SFX, CSS & assets", async () => {
  const { THEMES } = await import("../module/ui/themes.mjs");
  const { SFX_NAMES, SFX_LEVEL_TRIM } = await import("../module/ui/sfx.mjs");

  const NEW_THEMES = ["aeldari", "drukhari", "haemonculi", "harlequin"];
  for (const t of NEW_THEMES) {
    assert.ok(THEMES[t], `THEMES must include ${t}`);
    assert.equal(THEMES[t].swatches.length, 5, `THEMES.${t} must have 5 swatches`);
    assert.ok(THEMES[t].pause?.title, `THEMES.${t} must define pause copy`);

    for (const kind of ["click", "tab", "open", "pause", "unpause"]) {
      const cue = `${kind}-${t}`;
      assert.ok(SFX_NAMES.includes(cue), `SFX_NAMES must include ${cue}`);
      assert.ok(Number.isFinite(SFX_LEVEL_TRIM[cue]), `SFX_LEVEL_TRIM must include ${cue}`);
    }

    const expectedAssets = [
      `assets/rogue-trader/ui/rt-dock-chassis-${t}.webp`,
      `assets/rogue-trader/ui/rt-hud-chassis-${t}.webp`,
      `assets/rogue-trader/ui/rt-ship-chassis-${t}.webp`,
      `assets/rogue-trader/ui/rt-wing-finial-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-panel-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-dial-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-auspex-well-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-btn-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-well-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-ico-frame-${t}.webp`,
      `assets/rogue-trader/ui/rt-chat-lozenge-${t}.webp`,
      `assets/rogue-trader/ui/rt-rail-plate-${t}.webp`,
      `assets/rogue-trader/ui/rt-rail-btn-${t}.webp`,
      `assets/rogue-trader/ui/rt-rail-btn-active-${t}.webp`,
      `assets/rogue-trader/ui/rt-star-chart-bg-${t}.webp`,
      `assets/rogue-trader/sheet/cs-panel-${t}.webp`,
      `assets/rogue-trader/sheet/cs-header-${t}.webp`,
      `assets/rogue-trader/sheet/cs-canvas-bg-${t}.webp`,
      `assets/rogue-trader/sheet/cs-portrait-${t}.webp`,
      `assets/rogue-trader/sheet/cs-stat-${t}.webp`,
      `assets/rogue-trader/sheet/fate-${t}.webp`,
      `assets/themes/banner-${t}.webp`,
      `assets/themes/sigil-${t}.png`
    ];
    for (const rel of expectedAssets) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing theme asset: ${rel}`);
    }

    for (const cssRel of [
      "styles/themes/rogue-trader.css",
      "styles/themes/themes.css",
      "styles/themes/core-ui.css",
      "styles/themes/ui.css",
      "styles/themes/tokens.css",
      "styles/cog/cog-nav.css",
      "styles/cog/cog-hud.css",
      "styles/cog/cog-ship-hud.css",
      "styles/cog/cog-sheet-reliquary.css",
      "styles/cog/cog-ship-reliquary.css",
      "styles/cog/cog-chat-vox.css"
    ]) {
      assert.match(read(cssRel), new RegExp(`wh-theme-${t}\\b`), `${cssRel} must include .wh-theme-${t}`);
    }
    assert.match(read("styles/ui/system-settings.css"), new RegExp(`\\.whs-tc-${t}\\b`), `system-settings.css must style .whs-tc-${t}`);
  }

  // Aeldari v2, Drukhari v2 & Haemonculi v2 visual identity guards
  const rtCss = read("styles/themes/rogue-trader.css");
  const casingCss = read("styles/themes/casing.css");
  const sheetRelCss = read("styles/cog/cog-reliquary-tokens.css") + "\n" + read("styles/cog/cog-sheet-reliquary.css");

  assert.match(rtCss, /--rt-acc:\s*#48dce0/, "Aeldari v2 must use Infinity Circuit aquamarine #48dce0");
  assert.match(rtCss, /--ael-arch-sm:/, "Aeldari v2 must define organic petal arch radius tokens");
  assert.match(rtCss, /--ael-ruby:\s*#cf355c/, "Aeldari v2 must define Craftworld ruby Waystone accent #cf355c");
  assert.match(casingCss, /html\.wh-theme-aeldari \.application\.wh-cog\.wh-cog \.whc-seal-wax/, "Aeldari v2 must style bespoke Wraithbone Waystone casing seal");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-idle-aeldari.webp")), "Aeldari v2 idle tab plate must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-active-aeldari.webp")), "Aeldari v2 active tab plate must exist");
  assert.match(sheetRelCss, /--cs-tab-idle-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-idle-aeldari\.webp"\)/, "Aeldari v2 must bind bespoke idle tab asset");
  assert.match(sheetRelCss, /--cs-tab-active-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-active-aeldari\.webp"\)/, "Aeldari v2 must bind bespoke active tab asset");

  assert.match(rtCss, /--rt-acc:\s*#96ee26/, "Drukhari must use acidic chartreuse #96ee26");
  assert.match(rtCss, /--drk-cut-sm:/, "Drukhari must define razor-cut clip-path tokens");
  assert.match(casingCss, /html\.wh-theme-drukhari \.application\.wh-cog\.wh-cog \.whc-seal-wax/, "Drukhari must style bespoke casing seal");
  assert.doesNotMatch(rtCss, /#3be095/i, "No legacy seafoam #3be095 in rogue-trader.css");
  assert.match(rtCss, /--rt-acc:\s*#dc2a4d/, "Haemonculi must use arterial ruby-crimson #dc2a4d");
  assert.match(rtCss, /--hmc-cut-sm:/, "Haemonculi must define Drukhari-kin razor-cut clip-path tokens");
  assert.match(casingCss, /html\.wh-theme-haemonculi \.application\.wh-cog\.wh-cog \.whc-seal-wax/, "Haemonculi must style bespoke anatomical casing seal");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-idle-haemonculi.webp")), "Haemonculi burgundy idle tab plate must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-active-haemonculi.webp")), "Haemonculi burgundy active tab plate must exist");
  assert.match(sheetRelCss, /--cs-tab-idle-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-idle-haemonculi\.webp"\)/, "Haemonculi must bind burgundy idle tab asset");
  assert.match(sheetRelCss, /--cs-tab-active-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-active-haemonculi\.webp"\)/, "Haemonculi must bind burgundy active tab asset");
  assert.match(rtCss, /--rt-acc:\s*#f03878/, "Harlequin must use Laughing God carmine #f03878");
  assert.match(rtCss, /--hlq-prism:\s*#3ef2e8/, "Harlequin must define Domino-Field turquoise prism #3ef2e8");
  assert.match(rtCss, /--hlq-lozenge:/, "Harlequin must define faceted diamond lozenge clip-path token");
  assert.match(casingCss, /html\.wh-theme-harlequin \.application\.wh-cog\.wh-cog \.whc-seal-wax/, "Harlequin must style bespoke Laughing God diamond brooch casing seal");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-idle-harlequin.webp")), "Harlequin idle tab plate must exist");
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/sheet/cs-tab-active-harlequin.webp")), "Harlequin active tab plate must exist");
  assert.match(sheetRelCss, /--cs-tab-idle-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-idle-harlequin\.webp"\)/, "Harlequin must bind idle tab asset");
  assert.match(sheetRelCss, /--cs-tab-active-url:\s*url\("\.\.\/\.\.\/assets\/rogue-trader\/sheet\/cs-tab-active-harlequin\.webp"\)/, "Harlequin must bind active tab asset");
  assert.match(sheetRelCss, /var\(--cs-tab-idle-url,/, "Sheet tabs must consume --cs-tab-idle-url");
  assert.match(sheetRelCss, /var\(--cs-tab-active-url,/, "Sheet tabs must consume --cs-tab-active-url");

  // Bespoke material buttons/plates/slots/bars/tabs (Haemonculi = bone, Drukhari = pure metal, Aeldari = light gold)
  for (const theme of ["aeldari", "drukhari", "haemonculi"]) {
    for (const part of ["tab-idle", "tab-active", "mini-plate", "well-slot", "bar-track", "sec-bar"]) {
      const rel = `assets/rogue-trader/sheet/cs-${part}-${theme}.webp`;
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `Bespoke theme button/control asset must exist: ${rel}`);
      assert.match(
        sheetRelCss,
        new RegExp(`cs-${part}-${theme}\\.webp`),
        `cog-sheet-reliquary.css must bind cs-${part}-${theme}.webp`
      );
    }
  }
  assert.doesNotMatch(
    sheetRelCss,
    /html\.wh-theme-drukhari\s*\{[^}]*--cs-tab-flt:\s*saturate\(/,
    "Drukhari bespoke pure-metal tabs must not apply legacy hue-rotate filter"
  );
});

test("scene dock: compact mode, full/compact toggle, free dragging clamp & popover auto-flip work across all themes", async () => {
  const { clampDockPos, computePopoverPlacement, normalizeDockStyle } = await import("../module/apps/scene-dock-layout.mjs");
  const { renderDockHTML } = await import("../module/apps/scene-dock.mjs");
  const { CLIENT_SETTING_ITEMS } = await import("../module/apps/settings/schema-items-client.mjs");

  assert.equal(normalizeDockStyle("compact"), "compact");
  assert.equal(normalizeDockStyle("full"), "full");
  assert.equal(normalizeDockStyle("invalid"), "full");

  // Clamping keeps dock strictly inside viewport
  assert.deepEqual(clampDockPos(-120, -40, 360, 70, 1920, 1080), { x: 6, y: 6 });
  assert.deepEqual(clampDockPos(2500, 1400, 360, 70, 1920, 1080), { x: 1554, y: 1004 });
  assert.deepEqual(clampDockPos(500, 300, 360, 70, 1920, 1080), { x: 500, y: 300 });

  // Popover flips upward near bottom and right-aligns near right edge
  assert.deepEqual(computePopoverPlacement({ left: 20, top: 20, right: 380, bottom: 90 }, 1920, 1080), { flipUp: false, alignRight: false });
  assert.deepEqual(computePopoverPlacement({ left: 1580, top: 960, right: 1900, bottom: 1030 }, 1920, 1080), { flipUp: true, alignRight: true });

  // Render full vs compact vs collapsed with drag/mode/reset controls
  const model = {
    sceneName: "Врата Паутины", scopeLabel: "Мир-Корабль", thumb: "", alertTone: "", isGM: true, hazardBadge: null,
    auspex: { faIcon: "fa-sun", iconTone: "#ffd98a", top: "+18°C", sub: "Завеса 0" },
    veil: { signed: "0", tier: "calm", shortLabel: "Стабильна" },
    env: { rowLabel: "Среда", weatherFaIcon: "fa-sun", tempStr: "+18°C", tempTone: "#ffd98a", weatherLabel: "Ясно", gravStr: "1.0g", radActive: false, radLvl: 0, note: "" },
    night: { terror: 1, terrorTone: "ok", lightLabel: "Ясно" },
    sceneMeta: { gridText: "2 м", tokenCount: 2, combatActive: false, combatText: "Вне боя" },
    activeAlerts: [], players: []
  };
  const fullHtml = renderDockHTML(model, true, false, "full", true);
  assert.match(fullHtml, /wh-sd-sculpted/);
  assert.match(fullHtml, /data-sd-drag-handle="1"/);
  assert.match(fullHtml, /data-sd-mode-toggle="1"/);
  assert.match(fullHtml, /data-sd-reset-pos="1"/);

  const compactHtml = renderDockHTML(model, false, false, "compact", false);
  assert.match(compactHtml, /wh-sd-compact/);
  assert.match(compactHtml, /wh-sd-cmed-rim/);
  assert.match(compactHtml, /wh-sd-cwing/);
  assert.match(compactHtml, /data-sd-drag-handle="1"/);
  assert.match(compactHtml, /data-sd-mode-toggle="1"/);

  const settingItem = CLIENT_SETTING_ITEMS.find(i => i.key === "sceneDockStyle");
  assert.ok(settingItem, "CLIENT_SETTING_ITEMS must expose sceneDockStyle");
  assert.equal(settingItem.kind, "segmented");
});

test("visual unification: Protectorate uses architectural obsidian-brass surfaces and lazy CSS shares styles/ URL depth", () => {
  const secCss = read("styles/cog/cog-sector-reliquary.css");
  const idx = secCss.indexOf("13.7. Консоль Протектората");
  assert.ok(idx !== -1, "Section 13.7 Protectorate obsidian-brass unification block must exist");
  const sec137 = secCss.slice(idx);

  for (const selector of [
    "#wh-sector .sx-prot",
    "#wh-sector .px-left",
    "#wh-sector .px-center",
    "#wh-sector .px-right",
    "#wh-sector .px-pf-box",
    "#wh-sector .px-cycle-box",
    "#wh-sector .px-filter a.on",
    "#wh-sector .px-world",
    "#wh-sector .px-world.dim",
    "#wh-sector .px-w-acts button",
    "#wh-sector .px-raw",
    "#wh-sector .px-imp"
  ]) {
    assert.ok(sec137.includes(selector), `Section 13.7 must style ${selector}`);
  }
  assert.match(sec137, /#wh-sector \.px-filter a\.on\s*\{[^}]*background:\s*var\(--sx-on-bg\)/,
    "#wh-sector .px-filter a.on must override pale brass background with var(--sx-on-bg)");
  assert.match(sec137, /#wh-sector \.px-world\s*\{[^}]*border-image:\s*none[^}]*background:\s*linear-gradient\([^}]*var\(--sx-card-0\)/,
    "#wh-sector .px-world must clear 9-slice border-image and use themed card surface gradient");
  assert.match(secCss, /html\.wh-theme-imperium:is\([^)]*\.wh-mode-violet[\s\S]{0,600}--sx-card-0:\s*color-mix\(/,
    "Imperium wh-mode-* token block must elevate --sx-card-0 for dark modes like violet");

  const lazyJs = read("module/helpers/lazy-css.mjs");
  assert.match(lazyJs, /styles\/lazy-\$\{key\}\.css/, "lazy-css.mjs must load flat styles/lazy-<key>.css");
  assert.doesNotMatch(lazyJs, /styles\/lazy\/\$\{key\}\.css/, "lazy-css.mjs must not nest lazy bundles under styles/lazy/");

  const buildJs = read("tools/build-release.mjs");
  assert.match(buildJs, /targetRelPosix:\s*"styles"/, "build-release.mjs must emit lazy CSS at targetRelPosix: 'styles'");
  assert.doesNotMatch(buildJs, /targetRelPosix:\s*"styles\/lazy"/, "build-release.mjs must not emit lazy CSS at depth 2 (styles/lazy)");
});

test("release cascade, select/input clipping, terminal bar, xenos litanies & bestiary lore invariants hold", async () => {
  const { PRE_CORE_BUNDLES } = await import("../module/helpers/lazy-css.mjs");
  for (const key of ["chargen", "veil", "vehicle", "bestiary", "battle-hq"]) {
    assert.ok(PRE_CORE_BUNDLES.has(key), `PRE_CORE_BUNDLES must include ${key} so release matches dev CSS cascade order`);
  }
  const lazyJs = read("module/helpers/lazy-css.mjs");
  assert.match(lazyJs, /const preCore = PRE_CORE_BUNDLES\.has\(key\)/,
    "lazy-css.mjs must check PRE_CORE_BUNDLES for core insertion order");
  assert.match(lazyJs, /if\s*\(\s*coreNode\?\.parentNode\s*&&\s*preCore\s*\)\s*coreNode\.parentNode\.insertBefore\(el,\s*coreNode\)/,
    "lazy-css.mjs must insert PRE_CORE_BUNDLES before coreNode");

  const cgCss = read("styles/cog/cog-chargen.css");
  assert.match(cgCss, /\.wh-cgn\.wh-cog\.wh-holo\s+\.cg-root\s*\{[\s\S]{0,900}grid-template-columns:\s*224px\s+minmax\(0,\s*1fr\)\s+224px/,
    "cog-chargen.css must keep 3-column layout matching .cg-rail/.cg-main/.cg-telem");

  // Single-line <select> and search <input> with border-image must use border: 1px solid transparent + explicit line-height
  for (const [rel, needle] of [
    ["styles/cog/cog-dialogs-rt.css", ".window-content select {"],
    ["styles/cog/cog-scene-nexus.css", ".wh-nx-add select {"],
    ["styles/cog/cog-actors-reliquary.css", ".window-content select {"],
    ["styles/cog/cog-craft-reliquary.css", ".window-content select {"],
    ["styles/cog/cog-sheet-reliquary.css", ".window-content select {"]
  ]) {
    const css = read(rel);
    const idx = css.indexOf(needle);
    assert.ok(idx !== -1, `${rel} must contain ${needle}`);
    const block = css.slice(idx, idx + 1100);
    assert.match(block, /border:\s*1px\s+solid\s+transparent\s*!important/, `${rel} ${needle} must not use thick border that clips text`);
    assert.match(block, /line-height:\s*1\.[123]/, `${rel} ${needle} must explicitly override Foundry line-height`);
  }

  const hwCss = read("styles/themes/cogitator-hardware.css");
  assert.match(hwCss, /\.whc-term-xp\s*\{[^}]*flex:\s*0\s+0\s+auto\s*!important[\s\S]{0,120}width:\s*auto\s*!important/,
    "cogitator-hardware.css must prevent Foundry button width/flex from crushing .whc-term-xp");

  const appsCss = read("styles/cog/cog-apps-reliquary.css");
  assert.match(appsCss, />\s*\.whc-casing\s+\.whc-footer\s*\{[^}]*bottom:\s*-10px/,
    "cog-apps-reliquary.css must position .whc-footer inside the 12px bottom Reliquary frame");
  assert.match(appsCss, />\s*\.whc-term-bar\s*\{/, "cog-apps-reliquary.css must style .whc-term-bar for app windows");

  // Aeldari, Drukhari & Haemonculi litanies and sheet header labels
  const chromeJs = read("module/sheets/v2/cog-chrome.mjs");
  const casingCss = read("styles/themes/casing.css");
  const headerHbs = read("templates/actor/parts/header.hbs");
  const themesCss = read("styles/themes/themes.css");
  for (const t of ["aeldari", "drukhari", "haemonculi", "harlequin"]) {
    assert.ok(chromeJs.includes(`data-t="${t}"`), `cog-chrome.mjs must emit data-t="${t}" litany/cant`);
    assert.ok(casingCss.includes(`data-t="${t}"`), `casing.css must toggle data-t="${t}"`);
  }
  for (const cls of ["wt-a", "wt-d", "wt-h", "wt-q"]) {
    assert.ok(headerHbs.includes(cls), `header.hbs must include .${cls} theme label`);
    assert.ok(themesCss.includes(`.${cls}`), `themes.css must toggle .${cls}`);
  }

  // Bestiary subfaction hint must never mention геносемя for Xenos
  const { subfactionHintText } = await import("../module/apps/bestiary/view-catalog.mjs");
  assert.doesNotMatch(subfactionHintText({ faction: "Друкхари", variants: [{}] }), /геносем/i);
  assert.doesNotMatch(subfactionHintText({ faction: "Аэльдари", variants: [{}] }), /геносем/i);
  assert.doesNotMatch(subfactionHintText({ faction: "Корсары Аэльдари", variants: [{}] }), /геносем/i);
  assert.doesNotMatch(subfactionHintText({ faction: "Тираниды", variants: [{}] }), /геносем/i);
  assert.doesNotMatch(subfactionHintText({ faction: "Культ Генокрадов", variants: [{}] }), /геносем/i);
  assert.match(subfactionHintText({ faction: "Космодесант", variants: [{}] }), /геносемя/i);
  assert.match(subfactionHintText({ faction: "Космодесант Хаоса", variants: [{}] }), /геносемя/i);

  // Foundry v13/v14 @layer detection in lazy-css.mjs + belt-and-suspenders icon/handle/choice guards
  const { findCoreStylesheet } = await import("../module/helpers/lazy-css.mjs");
  const mockCoreStyle = { textContent: '@import url("systems/warhammer-dbc/styles/warhammer-dbc.css") layer(system);' };
  const mockDoc = {
    styleSheets: [],
    head: {
      querySelector: () => null,
      querySelectorAll: () => [mockCoreStyle],
    },
  };
  assert.deepEqual(findCoreStylesheet(mockDoc), { node: mockCoreStyle, layer: "system" });

  assert.match(lazyJs, /@import\s+url\(/, "lazy-css.mjs must wrap layered lazy CSS via @import url(...) layer(...)");
  assert.match(lazyJs, /layer\(\$\{safeLayer\}\)/, "lazy-css.mjs must preserve detected Foundry CSS cascade layer");
  assert.match(lazyJs, /\[data-wh-lazy-css=/, "lazy-css.mjs must deduplicate both <link> and <style> lazy entries");
  assert.match(lazyJs, /--wh-lazy-css:2/, "lazy-css.mjs must include CSSOM layer probe fallback");

  assert.match(cgCss, /\.cg-medal:not\(:has\(>\s*\.cg-icon-img\)\)/, "cog-chargen.css must not draw circular fallback borders around .cg-icon-img medallions");
  assert.match(cgCss, /\.cg-arch\s+\.ico:not\(:has\(>\s*\.cg-icon-img\)\)/, "cog-chargen.css must not draw 6px chamfered borders around .cg-icon-img archetypes");
  assert.match(cgCss, /\.cg-icon:not\(\.cg-icon-img\)/, "cog-chargen.css must scope 72%/28px vector sizing away from .cg-icon-img");
  assert.match(cgCss, /\.cg-training-choice\.has-preview:not\(\.wild\)\s*\{[^}]*flex-direction:\s*column/, "cog-chargen.css must stack .cg-training-choice.has-preview cleanly");

  const secCss = read("styles/cog/cog-sector.css");
  assert.match(secCss, /#wh-sector\s+\.sx-handle:not\(\.sx-winged\)\s*\{/, "cog-sector.css fallback handle must not paint dark box over .sx-winged");

  const navCss = read("styles/cog/cog-nav.css");
  assert.match(navCss, /#wh-sector\s+\.sx-wing\s*\{[^}]*display:\s*none/, "cog-nav.css must render sector handle as a single monolithic plaque without detached wing cutouts");
  assert.match(navCss, /#wh-sector\s+\.sx-handle-plate\s*\{[\s\S]{0,600}border-image-source:\s*var\(--rt-chat-btn-url/, "cog-nav.css monolithic sector handle must use themed --rt-chat-btn-url 9-slice art");
  assert.match(navCss, /html\.wh-theme-haemonculi\s+#wh-sector\s+\.sx-handle-plate::before/, "cog-nav.css must tint Haemonculi monolithic plaque interior so it never renders as a flat black box");
  assert.match(navCss, /html\.wh-theme-drukhari\s+#wh-sector\s+\.sx-handle-plate::before/, "cog-nav.css must tint Drukhari monolithic plaque interior so it never renders as a flat black box");
  assert.match(navCss, /html\.wh-theme-harlequin\s+#wh-sector\s+\.sx-handle-plate::before/, "cog-nav.css must tint Harlequin monolithic plaque interior");

  const hudCss = read("styles/cog/cog-hud.css");
  assert.match(hudCss, /html\.wh-theme-haemonculi\s+\.whx-wing\s*\{[^}]*top:\s*27\.6%/, "cog-hud.css must fit wings inside Haemonculi chassis");
  assert.match(hudCss, /html\.wh-theme-haemonculi\s+\.whx-socket\s*\{[^}]*top:\s*33\.9%/, "cog-hud.css must center Haemonculi weapon sockets");
  assert.match(hudCss, /html\.wh-theme-haemonculi\s+\.whx-pedestal\s*\{[^}]*top:\s*66\.4%/, "cog-hud.css must seat Haemonculi pedestal plaque inside frame");
  assert.match(hudCss, /html\.wh-theme-drukhari\s+\.whx-wing\s*\{[^}]*top:\s*32\.6%/, "cog-hud.css must fit wings inside Drukhari chassis");
  assert.match(hudCss, /html\.wh-theme-drukhari\s+\.whx-socket\s*\{[^}]*top:\s*35\.9%/, "cog-hud.css must center Drukhari weapon sockets");
  assert.match(hudCss, /html\.wh-theme-drukhari\s+\.whx-pedestal\s*\{[^}]*top:\s*66\.2%/, "cog-hud.css must seat Drukhari pedestal plaque inside frame");
  assert.match(hudCss, /html\.wh-theme-harlequin\s+\.whx-wing\s*\{[^}]*top:\s*32\.8%/, "cog-hud.css must fit wings cleanly inside Harlequin chassis well (below diamond bezel)");
  assert.match(hudCss, /html\.wh-theme-harlequin\s+\.whx-orb-port\s*\{[^}]*top:\s*26\.2%/, "cog-hud.css must center Harlequin portrait orb inside central circular bezel");
  assert.match(hudCss, /html\.wh-theme-harlequin\s+\.whx-socket\s*\{[^}]*top:\s*36\.8%/, "cog-hud.css must center Harlequin weapon sockets inside circular gold rings");
  assert.match(hudCss, /html\.wh-theme-harlequin\s+\.whx-pedestal\s*\{[^}]*top:\s*69\.5%/, "cog-hud.css must seat Harlequin pedestal plaque inside frame");

  const shipHudCss = read("styles/cog/cog-ship-hud.css");
  assert.match(shipHudCss, /html\.wh-theme-haemonculi\s+\.whs4\s+\.whs-wing\s*\{[^}]*top:\s*29\.6%/, "cog-ship-hud.css must fit wings inside Haemonculi ship chassis");
  assert.match(shipHudCss, /html\.wh-theme-drukhari\s+\.whs4\s+\.whs-wing\s*\{[^}]*top:\s*31\.6%/, "cog-ship-hud.css must fit wings inside Drukhari ship chassis");
  assert.match(shipHudCss, /html\.wh-theme-harlequin\s+\.whs4\s+\.whs-wing\s*\{[^}]*top:\s*32\.2%/, "cog-ship-hud.css must fit wings cleanly inside Harlequin ship chassis well (no jewel/bezel overlap)");

  // Regression guards for Combat Tracker core CSS, Settings links, Harlequin dock/sheet/CRT polish
  const combatReliqCss = read("styles/cog/cog-combat-wheel-reliquary.css");
  assert.match(combatReliqCss, /\.gmc-cbt-bar\s*\{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/, "cog-combat-wheel-reliquary.css must keep .gmc-cbt-bar styled as a 4-column single row in core CSS (not lazy-only)");
  assert.match(combatReliqCss, /li\.combatant\s*\{[^}]*display:\s*grid\s*!important/, "cog-combat-wheel-reliquary.css must use a 3-column grid on li.combatant so initiative never overlaps row buttons");
  const coreUiCssGuard = read("styles/themes/core-ui.css");
  assert.match(coreUiCssGuard, /#settings\s+a\.button:not\(\.whs-sidebar-launch\)/, "core-ui.css must style #settings a.button links with the same forged 9-slice frame as buttons");
  assert.match(hwCss, /html:not\(\.wh-theme-imperium\)\s+\.whc-mode-switch\s*\{[^}]*display:\s*none\s*!important/, "cogitator-hardware.css must hide Imperium CRT screen-mode switcher on non-Imperium themes (including Harlequin)");
  assert.match(navCss, /html\.wh-theme-harlequin\s+#wh-scene-dock\s*\{[\s\S]{0,400}--sd-foot-t:\s*77\.5%/, "cog-nav.css must seat Harlequin Scene Dock footer inside slot 2 (below the gold divider)");
});

test("Reliquary sheet bars, meters, scene-controls hover, HUD & Drukhari/Haemonculi clipping invariants hold", () => {
  const sheetCss = read("styles/cog/cog-sheet-reliquary.css");
  const tabsCss = read("styles/cog/cog-sheet-tabs-reliquary.css");
  const statsCss = read("styles/cog/cog-stats.css");
  const bodyCss = read("styles/cog/cog-body.css");
  const hudCss = read("styles/cog/cog-hud.css");
  const rtCss = read("styles/themes/rogue-trader.css");
  const coreUiCss = read("styles/themes/core-ui.css");
  const voxCss = read("styles/cog/cog-chat-vox.css");
  const dlgCss = read("styles/cog/cog-dialogs-rt.css");

  // 1. Progress-bar base rule uses :where() so .stx-m-bar/.xp-bar (24px) & .gl-bar (28px) are never crushed to 14px
  assert.match(sheetCss, /:where\(\s*\.cg-segbar\.fatigue-bar,\s*\.stx-m-bar,\s*\.cbx-wbar,\s*\.xp-bar,\s*\.gl-bar/,
    "cog-sheet-reliquary.css must use :where() on shared progress bar base rule");
  assert.match(sheetCss, /:is\(\.stx-m-bar,\s*\.xp-bar\)\s*\{[^}]*height:\s*24px\s*!important/,
    "cog-sheet-reliquary.css must keep .stx-m-bar and .xp-bar tall enough for percent labels");
  assert.match(sheetCss, /\.sheet-body\s*\{[^}]*container-type:\s*inline-size/,
    "cog-sheet-reliquary.css must establish inline-size container on .sheet-body");
  assert.match(sheetCss, /nav\.sheet-tabs\s+\.item\s*>\s*span\s*\{[^}]*display:\s*inline\s*!important/,
    "cog-sheet-reliquary.css must keep sidebar tab labels visible on narrow sheets");

  // 2. Insanity/Corruption meters stay side-by-side on standard sheets and wrap gracefully inside narrow columns
  assert.match(statsCss, /\.stx-mind\s*\{[^}]*minmax\(min\(100%,\s*340px\),\s*1fr\)/,
    "cog-stats.css .stx-mind must stay 2-column side-by-side on standard sheet widths");
  assert.match(statsCss, /\.stx-meter\s*\{[^}]*flex-wrap:\s*wrap/,
    "cog-stats.css .stx-meter must allow wrapping when buttons exceed column width");

  // 3. ActiveEffect title span is not squashed into a 24px circular button; apt-count uses wide pill
  assert.match(tabsCss, /button\.ae-edit-btn/,
    "cog-sheet-tabs-reliquary.css must qualify button.ae-edit-btn so ActiveEffect title spans stay full width");
  assert.match(tabsCss, /\.apt-count\s*\{[^}]*min-width:\s*32px\s*!important/,
    "cog-sheet-tabs-reliquary.css must give .apt-count capsule room for 8/8 fraction");

  // 4. Body crit badge does not overlap wounds readout
  assert.match(bodyCss, /\.bcx-ro-crit\s*\{[^}]*position:\s*static;\s*grid-column:\s*1\s*\/\s*-1/,
    "cog-body.css .bcx-ro-crit must sit in its own grid row without overlapping .bcx-ro-v");

  // 5. Scene Controls hover must never revert to flat dark square (core-ui.css fallback uses :where)
  assert.match(coreUiCss, /:where\(#scene-controls\s+\.ui-control:hover/,
    "core-ui.css must lower #scene-controls :hover fallback specificity via :where()");
  assert.match(voxCss, /html\s+body\s+#scene-controls\s+:is\([^)]*menu\s*>\s*li\s*>\s*button[^)]*\):hover\s*\{[^}]*--rt-rail-btn-url/,
    "cog-chat-vox.css must preserve rt-rail-btn.webp on #scene-controls hover for all button types");

  // 6. Drukhari/Haemonculi polygon clip-path must exclude .wh-holo Reliquary windows and HUD .whx-tab badges
  assert.match(rtCss, /html\.wh-theme-drukhari\s+:is\([\s\S]{0,400}\.warhammer-dbc:not\(\.wh-holo\)\s+button/,
    "rogue-trader.css Drukhari polygon button clip-path must exclude .wh-holo");
  assert.match(rtCss, /html\.wh-theme-haemonculi\s+:is\([\s\S]{0,400}\.warhammer-dbc:not\(\.wh-holo\)\s+button/,
    "rogue-trader.css Haemonculi polygon button clip-path must exclude .wh-holo");
  assert.match(hudCss, /html\.wh-theme-drukhari\s+\.whx-bar\s+\.whx-tab\s*\{[^}]*clip-path:\s*none/,
    "cog-hud.css must not polygon-clip .whx-tab badges in Drukhari");
  assert.match(hudCss, /html\.wh-theme-haemonculi\s+\.whx-bar\s+\.whx-tab\s*\{[^}]*clip-path:\s*none/,
    "cog-hud.css must not polygon-clip .whx-tab badges in Haemonculi");
  assert.match(hudCss, /\.whx-w-foot\s*\{[^}]*grid-template-columns:\s*1\.24fr\s+1fr/,
    "cog-hud.css .whx-w-foot must allocate extra width for 'Снаряжение'");

  // 7. Test Dialog modifier box and segmented tray align at 40px border-box
  assert.match(dlgCss, /\.wh-test-dialog\s+\.wt-mod-box\s*\{[^}]*box-sizing:\s*border-box;\s*height:\s*40px/,
    "cog-dialogs-rt.css .wt-mod-box must use 40px border-box so inner nudge buttons fit comfortably");
});

test("deep visual & chat audit invariants: zero v1 seafoam/teal leaks, Vox dice/whisper/core cards, lazy-CSS guards & Haemonculi item skin", () => {
  // 1. Zero v1 Drukhari seafoam (59,224,149 / #3be095) or v1 Aeldari teal (92,242,222 / #5cf2de) across styles/
  const cssFiles = walkCss(path.join(ROOT, "styles"));
  const v1Leaks = [];
  for (const f of cssFiles) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const txt = fs.readFileSync(f, "utf8");
    if (/59,\s*224,\s*149|92,\s*242,\s*222|#3be095|#5cf2de/i.test(txt)) v1Leaks.push(rel);
  }
  assert.deepEqual(v1Leaks, [], `Legacy v1 Drukhari/Aeldari colors leaked in: ${v1Leaks.join(", ")}`);

  // 2. Chat Vox-Log: dice-tooltip internals, whisper/blind styling, High Contrast, Webway & GM/Veil core card styles
  const voxCss = read("styles/cog/cog-chat-vox.css");
  assert.match(voxCss, /\.chat-message\.wh-vx-msg\s+\.dice-roll\s+\.dice-tooltip\s+\.dice-rolls\s+\.roll\b/,
    "cog-chat-vox.css must style expanded .dice-tooltip dice rolls");
  assert.match(voxCss, /html\s+\.chat-message\.wh-vx-msg\.whisper\s+\.message-header::after/,
    "cog-chat-vox.css must give .whisper Vox cards distinct amethyst badge");
  assert.match(voxCss, /html\.wh-theme-imperium\.wh-mode-contrast\s+\.chat-message\.wh-vx-msg/,
    "cog-chat-vox.css must raise contrast tokens for High-Contrast mode");
  assert.match(voxCss, /\.gmc-card-head\s*\{/, "cog-chat-vox.css must ship core .gmc-card styles for players");
  assert.match(voxCss, /\.gmc-enricher\s*\{/, "cog-chat-vox.css must ship core .gmc-enricher styles for players");
  assert.match(voxCss, /\.chat-message\s+\.wh-ritual-fail\s*\{/, "cog-chat-vox.css must ship core .wh-ritual-fail styles");

  const chatCss = read("styles/ui/chat.css");
  assert.doesNotMatch(chatCss, /#chat-log\s+\.chat-message\.whisper\s*\*/,
    "chat.css must not use wildcard whisper * { opacity: 1 !important }");

  const wwDlgJs = read("module/apps/sector/webway/webway-dialogs.mjs");
  assert.doesNotMatch(wwDlgJs, /#fcf8ec/i, "postWebwayChatCard must not emit light cream inline background");
  assert.match(wwDlgJs, /wh-roll-result\s+wh-webway-card/, "postWebwayChatCard must emit .wh-roll-result.wh-webway-card");

  // 3. Lazy-CSS entry guards
  assert.match(read("module/sheets/character/picker-gear.mjs"), /await\s+ensureStyle\("libraries"\)/);
  assert.match(read("module/sheets/character/picker-abilities.mjs"), /await\s+ensureStyle\("libraries"\)/);
  assert.match(read("module/apps/hacking/app.mjs"), /ensureStyle\("hacking"\)/);
  assert.match(read("module/apps/cogitator/scene-pins.mjs"), /ensureStyle\("cogitator"\)/);
  assert.match(read("module/apps/gm-console/enrichers.mjs"), /await\s+ensureStyle\("gm-console"\)/);
  assert.match(read("module/apps/bestiary/app.mjs"), /await\s+ensureStyles\(\["bestiary",\s*"ship"\]\)/);

  // 4. Item sheet Haemonculi/Harlequin/Necron skins, high-contrast .armor-power-title, and Setup Welcome Xenos cants
  const itemRelCss = read("styles/cog/cog-item-reliquary.css");
  assert.match(itemRelCss, /\[data-item-skin="haemonculi"\]/, "cog-item-reliquary.css must define haemonculi item skin");
  assert.match(itemRelCss, /\[data-item-skin="harlequin"\]/, "cog-item-reliquary.css must define harlequin item skin");
  assert.match(itemRelCss, /\[data-item-skin="necron"\]/, "cog-item-reliquary.css must define necron item skin");
  assert.match(itemRelCss, /\.armor-power-title/, "cog-item-reliquary.css must style .armor-power-title for dark readability");
  assert.match(itemRelCss, /--hw-crt:\s*var\(--cs-acc\)/, "cog-item-reliquary.css must bridge --hw-crt to --cs-acc");

  const setupHbs = read("templates/actor/parts/setup-welcome.hbs");
  for (const t of ["aeldari", "drukhari", "haemonculi", "harlequin", "necron"]) {
    assert.ok(setupHbs.includes(`data-t="${t}"`), `setup-welcome.hbs must include data-t="${t}" cant`);
  }

  // 5. GM Console launcher resize handler typo fixed & Foundry v14 sidebar collapse parity
  const gmcBoot = read("module/apps/gm-console/boot.mjs");
  assert.doesNotMatch(gmcBoot, /\bmountGmLauncher\b/, "boot.mjs must not reference undefined mountGmLauncher");
  const gmcCss = read("styles/ui/gm-console.css");
  assert.match(gmcCss, /body:has\(#sidebar:not\(:has\(#sidebar-content\.expanded\)\)\)\s+#wh-clocks-hud/,
    "gm-console.css must support Foundry v14 collapsed sidebar selector for #wh-clocks-hud");

  // 6. Chat Vox hero long Russian title guards (prevents orphan letter wraps like БДИТЕЛЬНОСТ / Ь) & compact Scene Dock wing hide
  const domBuildersSrc = read("module/helpers/chat-enhance/dom-builders.mjs");
  assert.match(domBuildersSrc, /is-word-lg/, "dom-builders.mjs must tag >=11-char words with .is-word-lg");
  assert.match(domBuildersSrc, /is-word-xl/, "dom-builders.mjs must tag >=14-char words with .is-word-xl");
  assert.match(domBuildersSrc, /lang="ru"/, "dom-builders.mjs must mark .wh-vx-hero-t with lang=\"ru\" for safe hyphenation");
  assert.match(voxCss, /\.wh-vx-hero-t\.is-word-lg\s*\{/, "cog-chat-vox.css must scale down .is-word-lg titles");
  assert.match(voxCss, /\.wh-vx-hero-t\.is-word-xl\s*\{/, "cog-chat-vox.css must scale down .is-word-xl titles");

  const navCss = read("styles/cog/cog-nav.css");
  assert.match(navCss, /\.wh-sd-cwing\s*\{[^}]*display:\s*none\s*!important/,
    "cog-nav.css must hide detached .wh-sd-cwing in compact Scene Dock");
});
