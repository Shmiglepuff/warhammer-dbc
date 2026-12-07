import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { clamp, formatSigned, normStr, cleanNorm } from "../module/helpers/utils.mjs";
import { gi } from "../module/helpers/gi.mjs";
import { ixRow, ixFrame } from "../module/apps/sector-ix.mjs";
import { auditSystem } from "../tools/validate-system.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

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

test("all 10 decomposed monolith facades stay thin and keep their modular subdirectories intact", () => {
  const facades = [
    ["module/hooks.mjs", "module/hooks", 100],
    ["module/combat/attack.mjs", "module/combat/attack", 100],
    ["module/sheets/sheet-helpers.mjs", "module/sheets/helpers", 120],
    ["module/sheets/item-sheet.mjs", "module/sheets/item", 140],
    ["module/sheets/ship-sheet.mjs", "module/sheets/ship", 160],
    ["module/sheets/character/creation.mjs", "module/sheets/character/creation", 100],
    ["module/automation/combat/chat-actions.mjs", "module/automation/combat/chat-actions", 100],
    ["module/apps/chargen.mjs", "module/apps/chargen", 240],
    ["module/apps/sector-drawer.mjs", "module/apps/sector", 220],
    ["module/seed/libraries.mjs", "module/seed/libraries", 60]
  ];
  for (const [facadeRel, dirRel, maxLines] of facades) {
    const facadePath = path.join(root, facadeRel);
    const dirPath = path.join(root, dirRel);
    assert.ok(fs.existsSync(facadePath), `Missing facade: ${facadeRel}`);
    assert.ok(fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory(), `Missing module block dir: ${dirRel}`);
    const lines = fs.readFileSync(facadePath, "utf8").split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `Facade ${facadeRel} grew too large: ${lines} lines (max ${maxLines})`);
    const subFiles = fs.readdirSync(dirPath).filter(f => f.endsWith(".mjs"));
    assert.ok(subFiles.length >= 4, `Expected >= 4 modular blocks in ${dirRel}, got ${subFiles.length}`);
  }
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
