import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { clamp, formatSigned, normStr, cleanNorm } from "../module/helpers/utils.mjs";
import { gi } from "../module/helpers/gi.mjs";
import { ixRow, ixFrame } from "../module/apps/sector-ix.mjs";
import { auditSystem } from "../tools/validate-system.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("shared utils (clamp, formatSigned, normStr, cleanNorm) behave consistently", () => {
  assert.equal(clamp(150, 0, 100), 100);
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(clamp(42, 0, 100), 42);
  assert.equal(formatSigned(10), "+10");
  assert.equal(formatSigned(-15), "-15");
  assert.equal(formatSigned(0), "±0");
  assert.equal(formatSigned(0, { zero: "0" }), "0");
  assert.equal(normStr("  Swift   Attack "), "swift attack");
  assert.equal(cleanNorm("  Awareness.; "), "awareness");
});

test("gi() sanitizes malicious icon names and escapes HTML titles", () => {
  const html = gi('sword" onclick="alert(1)', { title: '<img src=x onerror="alert(1)">' });
  assert.ok(!html.includes('onclick="alert'), "gi() must strip unsafe chars from icon name");
  assert.ok(!html.includes("<img"), "gi() must escape HTML tags in title");
  assert.ok(html.includes("&lt;img"));
});

test("sector-ix ixRow and ixFrame escape raw XSS payloads without double-escaping pre-escaped HTML", () => {
  const raw = ixRow({ name: '<script>alert("x")</script>' });
  assert.ok(!raw.includes("<script>"), "ixRow must escape raw HTML");
  assert.ok(raw.includes("&lt;script&gt;"));

  const preEscaped = ixRow({ name: "House &amp; Void" });
  assert.ok(preEscaped.includes("House &amp; Void"));
  assert.ok(!preEscaped.includes("&amp;amp;"), "ixRow must not double-escape existing HTML entities");

  const frame = ixFrame({ title: '<b>Bad</b>', sub: '"Quote"' });
  assert.ok(!frame.includes("<b>Bad</b>"));
  assert.ok(frame.includes("&lt;b&gt;Bad&lt;/b&gt;"));
});

test("all 30 decomposed monolith facades stay thin and keep their modular block directories intact", () => {
  const facades = [
    // v0.4–v0.5 blocks
    ["module/hooks.mjs", "module/hooks", 100, 4],
    ["module/combat/attack.mjs", "module/combat/attack", 100, 4],
    ["module/sheets/sheet-helpers.mjs", "module/sheets/helpers", 120, 4],
    ["module/sheets/item-sheet.mjs", "module/sheets/item", 140, 4],
    ["module/sheets/ship-sheet.mjs", "module/sheets/ship", 160, 4],
    ["module/sheets/character/creation.mjs", "module/sheets/character/creation", 100, 4],
    ["module/automation/combat/chat-actions.mjs", "module/automation/combat/chat-actions", 100, 4],
    ["module/apps/chargen.mjs", "module/apps/chargen", 240, 4],
    ["module/apps/sector-drawer.mjs", "module/apps/sector", 220, 4],
    ["module/seed/libraries.mjs", "module/seed/libraries", 60, 4],
    // v0.6.0 strict modular block rebuild
    ["module/data/derived/character.mjs", "module/data/derived/character", 60, 10],
    ["module/helpers/socket-auth.mjs", "module/helpers/socket-auth", 60, 7],
    ["module/combat/damage.mjs", "module/combat/damage", 120, 6],
    ["module/combat/psy-effects.mjs", "module/combat/psy", 100, 7],
    ["module/combat/command.mjs", "module/combat/command", 100, 5],
    ["module/combat/auto-combat.mjs", "module/combat/auto-combat", 80, 5],
    ["module/combat/vehicle.mjs", "module/combat/vehicle", 80, 6],
    ["module/loyalists/engines.mjs", "module/constants/loyalist-engines", 20, 7],
    ["module/automation/core/derived-effects.mjs", "module/automation/core/derived", 130, 6],
    ["module/automation/combat/ablative-undo.mjs", "module/automation/combat/ablative", 70, 4],
    ["module/automation/combat/reaction-tracker.mjs", "module/automation/combat/reactions", 60, 3],
    ["module/automation/combat/turn-automation.mjs", "module/automation/combat/turn", 60, 4],
    ["module/automation/combat/two-weapon.mjs", "module/automation/combat/two-weapon", 50, 3],
    ["module/automation/apps/elite-engine-hub.mjs", "module/automation/apps/elite-hub", 60, 4],
    ["module/automation/apps/minion-manager.mjs", "module/automation/apps/minions", 60, 4],
    ["module/automation/apps/hotbar-macros.mjs", "module/automation/apps/hotbar", 50, 3],
    ["module/automation/rules/elite-gear.mjs", "module/automation/rules/elite", 50, 4],
    ["module/automation/rules/talent-pack.mjs", "module/automation/rules/talents", 40, 3],
    ["module/seed/world-sync.mjs", "module/seed/world-sync", 40, 6],
    ["module/apps/veil.mjs", "module/apps/veil", 40, 6],
    ["module/apps/cogitator.mjs", "module/apps/cogitator", 30, 7],
    ["module/apps/action-wheel.mjs", "module/apps/action-wheel", 30, 5],
    ["module/apps/protectorate-engine.mjs", "module/apps/protectorate", 70, 10],
    ["module/apps/protectorate-ui.mjs", "module/apps/protectorate", 30, 10],
    ["module/apps/hud.mjs", "module/apps/hud", 30, 4],
    ["module/sheets/character/psy.mjs", "module/sheets/character", 60, 10],
    ["module/sheets/character/tech.mjs", "module/sheets/character", 50, 10],
    ["module/sheets/character/attack.mjs", "module/sheets/character", 80, 10],
    ["module/sheets/character/pickers.mjs", "module/sheets/character", 50, 10],
    ["module/sheets/item/psy-constructor.mjs", "module/sheets/item", 60, 8],
    ["module/sheets/item/tech-constructor.mjs", "module/sheets/item", 50, 10],
    ["module/combat/tech-effects.mjs", "module/combat/psy", 100, 7],
    // v0.6.5 deep modular block rebuild
    ["module/data/derived/vehicle.mjs", "module/data/derived/vehicle", 20, 3],
    ["module/automation/core/derived/ae-processor.mjs", "module/automation/core/derived/ae", 110, 4],
    ["module/automation/combat/reactions/pool.mjs", "module/automation/combat/reactions", 40, 5],
    ["module/automation/apps/elite-hub/definitions.mjs", "module/automation/apps/elite-hub", 70, 5],
    ["module/seed/libraries/common.mjs", "module/seed/libraries", 70, 10],
    ["module/sheets/character/listeners/advance.mjs", "module/sheets/character/listeners", 30, 4],
    ["module/apps/chargen/step-origin-align.mjs", "module/apps/chargen", 40, 15],
    ["module/apps/chargen/step-training-powers.mjs", "module/apps/chargen", 30, 15],
    ["module/apps/chargen/step-chars-aptitudes.mjs", "module/apps/chargen", 30, 15],
    ["module/apps/sector/editor-wire.mjs", "module/apps/sector", 60, 15],
    ["module/apps/sector/map-render.mjs", "module/apps/sector", 50, 15],
    ["module/apps/sector-system.mjs", "module/apps/sector", 40, 15],
    ["module/apps/sector/atlas-store.mjs", "module/apps/sector", 45, 15],
    ["module/apps/systems-overview.mjs", "module/apps/protectorate", 45, 10],
    ["module/apps/settings/schema.mjs", "module/apps/settings", 35, 10],
    ["module/apps/bestiary.mjs", "module/apps/bestiary", 20, 4],
    ["module/apps/scene-nexus.mjs", "module/apps/nexus", 20, 3],
    ["module/apps/command-console.mjs", "module/apps/command", 110, 2]
  ];
  for (const [facadeRel, dirRel, maxLines, minBlocks] of facades) {
    const facadePath = path.join(root, facadeRel);
    const dirPath = path.join(root, dirRel);
    assert.ok(fs.existsSync(facadePath), `Missing facade: ${facadeRel}`);
    assert.ok(fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory(), `Missing module block dir: ${dirRel}`);
    const lines = fs.readFileSync(facadePath, "utf8").split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `Facade ${facadeRel} grew too large: ${lines} lines (max ${maxLines})`);
    const subFiles = fs.readdirSync(dirPath).filter(f => f.endsWith(".mjs"));
    assert.ok(subFiles.length >= minBlocks, `Expected >= ${minBlocks} modular blocks in ${dirRel}, got ${subFiles.length}`);
  }
});

test("strict architectural layer boundaries hold (zero forbidden upward imports)", () => {
  const FORBIDDEN = [
    ["constants", "combat"],
    ["constants", "automation"],
    ["constants", "nightlords"],
    ["constants", "apps"],
    ["constants", "sheets"],
    ["constants", "boot"],
    ["constants", "seed"],
    ["helpers", "apps"],
    ["helpers", "sheets"],
    ["helpers", "boot"],
    ["helpers", "seed"],
    ["combat", "sheets"],
    ["combat", "apps"],
    ["combat", "boot"],
    ["combat", "seed"],
    ["combat", "root"],
    ["loyalists", "automation"],
    ["loyalists", "apps"],
    ["loyalists", "sheets"],
    ["nightlords", "automation"],
    ["ui", "apps"],
    ["ui", "sheets"],
    ["sheets", "hooks"],
    ["sheets", "seed"],
    ["apps", "boot"],
    ["apps", "seed"],
    ["seed", "sheets"]
  ];
  const forbiddenSet = new Set(FORBIDDEN.map(([a, b]) => `${a}->${b}`));
  const IMP_RE = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|import\s*\()\s*["']([^"']+)["']/g;
  const walk = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p, out);
      else if (ent.name.endsWith(".mjs")) out.push(p);
    }
    return out;
  };
  const files = walk(path.join(root, "module"));
  const hits = [];
  for (const f of files) {
    const rel = path.relative(root, f).replace(/\\/g, "/");
    const fromLayer = rel.split("/")[1];
    const txt = fs.readFileSync(f, "utf8");
    IMP_RE.lastIndex = 0;
    let m;
    while ((m = IMP_RE.exec(txt)) !== null) {
      const spec = m[1];
      if (!spec.startsWith(".")) continue;
      const targetRel = path.relative(root, path.resolve(path.dirname(f), spec)).replace(/\\/g, "/");
      const toLayer = targetRel.startsWith("module/") ? targetRel.split("/")[1] : "root";
      if (forbiddenSet.has(`${fromLayer}->${toLayer}`)) {
        hits.push(`[${fromLayer}->${toLayer}] ${rel} -> ${targetRel}`);
      }
    }
  }
  assert.deepEqual(hits, [], `Forbidden architectural layer violations:\n${hits.join("\n")}`);

  // Eager boot lean check: toad-rules must stay decoupled from heavy loyalists.mjs & toad-extra.mjs
  const toadRulesSrc = fs.readFileSync(path.join(root, "module/helpers/toad-rules.mjs"), "utf8");
  assert.ok(!toadRulesSrc.includes("loyalists.mjs"), "toad-rules.mjs must not import 952KB loyalists.mjs");
  assert.ok(!toadRulesSrc.includes("toad-extra.mjs"), "toad-rules.mjs must not import 143KB toad-extra.mjs");
});

test("seed/runner.mjs ETag watch list covers every seed/libraries/*.mjs sub-module", () => {
  const runnerSrc = fs.readFileSync(path.join(root, "module/seed/runner.mjs"), "utf8");
  const libDir = path.join(root, "module/seed/libraries");
  for (const f of fs.readdirSync(libDir).filter(x => x.endsWith(".mjs"))) {
    assert.ok(runnerSrc.includes(`seed/libraries/${f}`), `seed/runner.mjs must watch seed/libraries/${f}`);
  }
});

test("dead CSS cleanup remains intact (cogitator-pause.css removed, hud.css lean with 4 live rules)", () => {
  assert.ok(!fs.existsSync(path.join(root, "styles/ui/cogitator-pause.css")), "Orphaned cogitator-pause.css should stay removed");
  const hudCss = fs.readFileSync(path.join(root, "styles/ui/hud.css"), "utf8");
  assert.ok(hudCss.split(/\r?\n/).length <= 40, "hud.css should only keep the 4 live container/hotbar rules");
  assert.ok(hudCss.includes("#wh-hud"));
  assert.ok(hudCss.includes("body.wh-hud-on #hotbar"));
  assert.ok(hudCss.includes("body.wh-hud-on.wh-hotbar-on #hotbar"));
  assert.ok(hudCss.includes("body.wh-hud-on #chat-notifications"));
});

test("auditSystem reports 0 errors, 0 broken imports, 0 static cycles, and 0 XSS heuristic warnings", async () => {
  const report = await auditSystem(root);
  assert.equal(report.ok, true);
  assert.equal(report.errors.length, 0);
  assert.equal(report.sections.imports.brokenImports.length, 0);
  assert.equal(report.sections.imports.cycles.length, 0);
  assert.equal(report.sections.xss.totalHits, 0, `Expected 0 XSS hits, found: ${JSON.stringify(report.sections.xss.perFile)}`);
});

test("all 25 compendium packs in system.json are bundled in packs/ with clean LevelDB files (no LOCK/LOG)", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));
  assert.equal(manifest.packs.length, 25);
  for (const p of manifest.packs) {
    const rel = String(p.path || "").replace(/^\.\//, "");
    const dir = path.join(root, rel);
    assert.ok(fs.existsSync(dir) && fs.statSync(dir).isDirectory(), `Missing bundled pack dir: ${rel}`);
    const files = fs.readdirSync(dir);
    assert.ok(files.includes("CURRENT"), `Pack ${p.name} missing CURRENT`);
    assert.ok(files.some(f => f.startsWith("MANIFEST-")), `Pack ${p.name} missing MANIFEST-*`);
    assert.ok(files.some(f => f.endsWith(".ldb")), `Pack ${p.name} missing compacted .ldb data`);
    for (const ephem of ["LOCK", "LOG", "LOG.old"]) {
      assert.ok(!files.includes(ephem), `Pack ${p.name} must not ship ephemeral ${ephem}`);
    }
  }
});

test("all seed/libraries/*.mjs batch writes use chunked _batchCreate/_batchUpdate (Socket.IO safe)", () => {
  const libDir = path.join(root, "module/seed/libraries");
  for (const f of fs.readdirSync(libDir).filter(x => x.endsWith(".mjs") && x !== "common.mjs")) {
    const src = fs.readFileSync(path.join(libDir, f), "utf8");
    const rawWrites = src.match(/\b(?:Item|Actor)\.(?:create|update)Documents\s*\(/g) || [];
    assert.equal(rawWrites.length, 0, `seed/libraries/${f} must use _batchCreate/_batchUpdate instead of raw ${rawWrites.join(", ")}`);
  }
});

test("DialogV2 in .wh-cog casing clamps to viewport and scrolls .dialog-content with pinned footer", () => {
  const casingCss = fs.readFileSync(path.join(root, "styles/cog/cog-casing.css"), "utf8");
  assert.match(casingCss, /\.application\.dialog\.wh-cog\.wh-cog\s*\{[^}]*max-height:\s*calc\(100vh\s*-\s*24px\)/s);
  assert.match(casingCss, /\.application\.dialog\.wh-cog\.wh-cog:not\([^)]+\)\s+\.dialog-content\s*\{[^}]*overflow-y:\s*auto/s);
  const attackCss = fs.readFileSync(path.join(root, "styles/cog/cog-attack.css"), "utf8");
  assert.match(attackCss, /\.wh-atk3-dialog\s+\.form-footer\s*\{[^}]*grid-template-columns:/s);
});

test("zero logic JS monoliths exceed 1,000 lines outside module/constants/", () => {
  const walk = (dir, out = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p, out);
      else if (ent.name.endsWith(".mjs")) out.push(p);
    }
    return out;
  };
  const offenders = [];
  for (const f of walk(path.join(root, "module"))) {
    const rel = path.relative(root, f).replace(/\\/g, "/");
    if (rel.startsWith("module/constants/")) continue;
    const lines = fs.readFileSync(f, "utf8").split(/\r?\n/).length;
    if (lines > 1000) offenders.push(`${rel} (${lines} L)`);
  }
  assert.deepEqual(offenders, [], `Logic JS monoliths > 1,000 lines found:\n${offenders.join("\n")}`);
});
