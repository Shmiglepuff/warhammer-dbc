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
