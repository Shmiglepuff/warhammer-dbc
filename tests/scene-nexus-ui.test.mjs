import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("SceneNexus defaults to spacious responsive dimensions and exposes labeled controls", () => {
  const appSrc = fs.readFileSync(path.join(root, "module/apps/nexus/app.mjs"), "utf8");
  const ctxSrc = fs.readFileSync(path.join(root, "module/apps/nexus/context.mjs"), "utf8");
  const tplSrc = fs.readFileSync(path.join(root, "templates/apps/scene-nexus.hbs"), "utf8");
  const cardSrc = fs.readFileSync(path.join(root, "templates/apps/nexus-card.hbs"), "utf8");
  const cssSrc = fs.readFileSync(path.join(root, "styles/ui/scene-nexus.css"), "utf8");

  // Default size increased well above old 1220x840 for spacious cutaway maps & larger cards
  assert.match(appSrc, /Math\.min\(1580/, "default width should target 1580px");
  assert.match(appSrc, /Math\.min\(960/, "default height should target 960px");

  // Navigation sidebar + visibility filter + edit mode wired in context and template
  assert.match(ctxSrc, /navGroups/);
  assert.match(ctxSrc, /visFilter/);
  assert.match(ctxSrc, /editMode/);
  assert.match(tplSrc, /data-nav-group="all"/);
  assert.match(tplSrc, /data-vis-filter="open"/);
  assert.match(tplSrc, /data-vis-filter="closed"/);
  assert.match(tplSrc, /data-act="editMode"/);

  // Card uses semantic <article> + labeled <footer> action buttons (no mystery icon-only primary row)
  assert.match(cardSrc, /<article class="wh-nx-card/);
  assert.match(cardSrc, /<footer class="wh-nx-actions"/);
  assert.match(cardSrc, /<span>\{\{#if open\}\}Скрыть\{\{else\}\}Открыть\{\{\/if\}\}<\/span>/);
  assert.match(cardSrc, /<span>Обзор<\/span>/);
  assert.match(cardSrc, /<span>Для всех<\/span>/);
  assert.match(cardSrc, /data-setentry=/);
  assert.match(cardSrc, /data-remove=/);

  // CSS uses container queries and left navigation rail
  assert.match(cssSrc, /container-type:\s*inline-size/);
  assert.match(cssSrc, /@container\s*\(max-width:/);
  assert.match(cssSrc, /\.wh-nx-nav\s*\{/);
});

test("SceneNexus map zoom/pan uses GPU rAF compositing without filter thrash or hull downscaling", () => {
  const shipMapJs = fs.readFileSync(path.join(root, "module/apps/nexus/ship-map.mjs"), "utf8");
  const panZoomJs = fs.readFileSync(path.join(root, "module/apps/nexus/ship-map-panzoom.mjs"), "utf8");
  const appJs = fs.readFileSync(path.join(root, "module/apps/nexus/app.mjs"), "utf8");
  const mapTpl = fs.readFileSync(path.join(root, "templates/apps/nexus-ship-map.hbs"), "utf8");
  const cssSrc = fs.readFileSync(path.join(root, "styles/ui/scene-nexus.css"), "utf8");

  assert.match(shipMapJs, /bindShipMapPanZoom/, "ship-map must delegate pan/zoom to ship-map-panzoom.mjs");
  assert.match(panZoomJs, /translate3d\(/, "ship-map-panzoom must use GPU translate3d() instead of 2D translate()");
  assert.match(panZoomJs, /requestAnimationFrame\(tick\)/, "ship-map-panzoom must coalesce zoom/pan writes into rAF");
  assert.match(panZoomJs, /new ResizeObserver/, "ship-map-panzoom must cache viewport size with ResizeObserver");
  assert.match(panZoomJs, /is-transforming/, "ship-map-panzoom must toggle is-transforming during zoom/pan");
  assert.match(panZoomJs, /\(nodesEl \|\| world\)\.style\.setProperty\("--inv-z"/, "ship-map-panzoom must scope --inv-z to .wh-sm-nodes");
  assert.match(appJs, /_smCleanups/, "SceneNexus.close must drain _smCleanups");
  assert.match(mapTpl, /class="wh-sm-hull-img"[^>]*data-wh-no-smooth="1"/, "2.5K hull image must opt out of smooth-thumbs 640px downscaling");

  // CSS GPU isolation & zero filter thrash on 2.5K hull and idle pins
  const hullBlock = cssSrc.slice(cssSrc.indexOf(".wh-sm-hull-img {"), cssSrc.indexOf(".wh-sm-vignette {"));
  assert.doesNotMatch(hullBlock, /filter\s*:/, ".wh-sm-hull-img must not run CSS filter on 2560x1440 image during zoom");

  const pinWrapIdx = cssSrc.indexOf(".wh-sm-pin-wrap {");
  const pinWrapBlock = cssSrc.slice(pinWrapIdx, cssSrc.indexOf("}", pinWrapIdx) + 1);
  assert.doesNotMatch(pinWrapBlock, /drop-shadow\(/, "Idle .wh-sm-pin-wrap must not stack drop-shadow filters across 40 nodes");

  const reticleIdx = cssSrc.indexOf(".wh-sm-reticle-img {");
  const reticleBlock = cssSrc.slice(reticleIdx, cssSrc.indexOf("}", reticleIdx) + 1);
  assert.doesNotMatch(reticleBlock, /drop-shadow\(/, "Animated .wh-sm-reticle-img must stay GPU-composited without drop-shadow filters");

  assert.match(cssSrc, /\.wh-sm-viewport\s*\{[^}]*contain:\s*layout paint style;/, ".wh-sm-viewport must isolate paint/layout");
  assert.match(cssSrc, /\.wh-sm-viewport:is\(\.is-transforming,\s*\.can-pan\)\s+\.wh-sm-world\s*\{[^}]*will-change:\s*transform;/, ".wh-sm-world must promote compositor layer during zoom/pan");
  assert.match(cssSrc, /\.wh-nx-card\s*\{[^}]*content-visibility:\s*auto;/, ".wh-nx-card must virtualize offscreen cards");
});

test("Global Reliquary --cs-* tokens stay eager in core CSS and every lazy theme defines --cs-panel-url", async () => {
  const { LAZY_CSS_BUNDLES, verifyGlobalReliquaryTokens } = await import("../tools/build-release.mjs");
  const mainCss = fs.readFileSync(path.join(root, "styles/warhammer-dbc.css"), "utf8");
  const lazyFlat = new Set(Object.values(LAZY_CSS_BUNDLES).flat());

  assert.match(mainCss, /@import\s+url\("cog\/cog-reliquary-tokens\.css"\);/, "warhammer-dbc.css must import cog/cog-reliquary-tokens.css");
  assert.ok(!lazyFlat.has("cog/cog-reliquary-tokens.css"), "cog/cog-reliquary-tokens.css must stay eager (never in LAZY_CSS_BUNDLES)");

  const nexusCogCss = fs.readFileSync(path.join(root, "styles/cog/cog-scene-nexus.css"), "utf8");
  assert.match(nexusCogCss, /border-image:\s*var\(--cs-panel-url,\s*url\(/, "cog-scene-nexus.css must include a fallback URL on --cs-panel-url");

  // Unit-check verifyGlobalReliquaryTokens catches missing core tokens and missing theme frames
  const badRes = verifyGlobalReliquaryTokens({
    "warhammer-dbc.css": "html{--cs-rim:#c49c4e}",
    "lazy-scene-nexus.css": ".x{border-image:var(--cs-panel-url)}",
    "lazy-theme-night.css": "html.wh-theme-night{--cs-rim:#fff}"
  });
  assert.ok(badRes.missingInCore.some(x => x.token === "--cs-panel-url"), "must flag --cs-panel-url missing from core");
  assert.ok(badRes.missingThemeFrames.includes("lazy-theme-night.css"), "must flag theme missing --cs-panel-url");
});
