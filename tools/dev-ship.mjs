#!/usr/bin/env node
// tools/dev-ship.mjs
// Unified developer workflow for warhammer-dbc:
//   - test-affected : auto-sync dbc-map index, find git-affected tests, run ONLY those tests (~3s)
//   - deploy        :
//       --css-only  : ui-audit + compile ONLY CSS bundles + mirror templates/lang (~2-3s!)
//       --fast      : incremental syntax check on changed .mjs + assets check + affected tests +
//                     auto CSS-only sync if no runtime .mjs changed, else esbuild + safe mirror (~5-25s!)
//       (default)   : full check-syntax -> validate-system -> assets -> affected tests -> build-release -> safe mirror
//       (packs/ in destination is NEVER touched in any mode!)
//   - release-check : git fetch + GitHub release comparison + version check + full verification gate
//
// Usage:
//   node tools/dev-ship.mjs test-affected [--all]
//   node tools/dev-ship.mjs deploy [--fast | --css-only] [--dest <path>] [--skip-tests] [--dry-run]
//   node tools/dev-ship.mjs release-check [--full-tests]

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { syncIncremental, computeAffectedTestsFromGit } from "./dbc-map.mjs";
import { buildOptimizedStyles } from "./build-release.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");
const DEFAULT_DEST = process.env.WHDBC_FOUNDRY_DEST || "D:\\Foundry\\Data\\systems\\warhammer-dbc";

function runStep(label, cmd, args, { cwd = ROOT, allowFail = false } = {}) {
  const t0 = Date.now();
  console.log(`\n[DEV-SHIP] >> ${label}: ${cmd} ${args.join(" ")}`);
  try {
    execFileSync(cmd, args, { cwd, stdio: "inherit" });
    console.log(`[DEV-SHIP] OK (${Date.now() - t0} ms): ${label}`);
    return true;
  } catch (err) {
    if (allowFail) {
      console.warn(`[DEV-SHIP] WARN (${Date.now() - t0} ms): ${label} exited non-zero`);
      return false;
    }
    throw err;
  }
}

function capture(cmd, args, cwd = ROOT) {
  try {
    return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    return null;
  }
}

function getGitChangedFiles() {
  const out = capture("git", ["status", "--porcelain"]) || "";
  return out
    .split(/\r?\n/)
    .map(l => l.slice(3).trim().replace(/^"|"$/g, ""))
    .filter(Boolean)
    .map(p => p.replace(/\\/g, "/"));
}

function checkChangedMjsSyntax(changedFiles) {
  const mjs = changedFiles.filter(f => f.endsWith(".mjs") && fs.existsSync(path.join(ROOT, f)));
  if (!mjs.length) {
    console.log("[DEV-SHIP] Incremental syntax check: 0 changed .mjs files (skipped).");
    return;
  }
  const t0 = Date.now();
  for (const f of mjs) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, f)], { cwd: ROOT, stdio: "inherit" });
  }
  console.log(`[DEV-SHIP] OK (${Date.now() - t0} ms): Incremental syntax check (${mjs.length} changed .mjs files)`);
}

function mirrorSubdirSafe(srcDir, dstDir, stats, { dryRun = false } = {}) {
  if (!fs.existsSync(srcDir)) return;
  if (!dryRun) fs.mkdirSync(dstDir, { recursive: true });
  const srcEnts = fs.readdirSync(srcDir, { withFileTypes: true });
  const keep = new Set(srcEnts.map(e => e.name));

  if (fs.existsSync(dstDir)) {
    for (const ex of fs.readdirSync(dstDir, { withFileTypes: true })) {
      if (!keep.has(ex.name)) {
        if (!dryRun) fs.rmSync(path.join(dstDir, ex.name), { recursive: true, force: true });
        stats.removed++;
      }
    }
  }
  for (const ent of srcEnts) {
    const sp = path.join(srcDir, ent.name);
    const dp = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      mirrorSubdirSafe(sp, dp, stats, { dryRun });
    } else if (ent.isFile()) {
      const ss = fs.statSync(sp);
      const ds = fs.existsSync(dp) ? fs.statSync(dp) : null;
      if (!ds || ds.size !== ss.size || Math.floor(ds.mtimeMs) !== Math.floor(ss.mtimeMs)) {
        if (!dryRun) {
          fs.copyFileSync(sp, dp);
          try { fs.utimesSync(dp, ss.atime, ss.mtime); } catch {}
        }
        stats.copied++;
      } else {
        stats.skipped++;
      }
    }
  }
}

function mirrorDistSafe(srcDist, dstRoot, { dryRun = false } = {}) {
  if (!fs.existsSync(srcDist)) throw new Error(`dist directory missing: ${srcDist}`);
  if (!fs.existsSync(dstRoot)) throw new Error(`Foundry destination missing: ${dstRoot}`);

  const stats = { copied: 0, skipped: 0, removed: 0, dirsPreserved: ["packs"] };
  const PRESERVE_TOP = new Set(["packs"]);

  const syncDir = (src, dst, depth = 0) => {
    if (!dryRun) fs.mkdirSync(dst, { recursive: true });
    const srcEnts = fs.readdirSync(src, { withFileTypes: true });
    const keep = new Set(srcEnts.map(e => e.name));

    if (fs.existsSync(dst)) {
      for (const ex of fs.readdirSync(dst, { withFileTypes: true })) {
        if (depth === 0 && PRESERVE_TOP.has(ex.name)) continue;
        if (!keep.has(ex.name)) {
          if (!dryRun) fs.rmSync(path.join(dst, ex.name), { recursive: true, force: true });
          stats.removed++;
        }
      }
    }

    for (const ent of srcEnts) {
      if (depth === 0 && PRESERVE_TOP.has(ent.name)) continue;
      const sp = path.join(src, ent.name);
      const dp = path.join(dst, ent.name);
      if (ent.isDirectory()) {
        syncDir(sp, dp, depth + 1);
      } else if (ent.isFile()) {
        const ss = fs.statSync(sp);
        const ds = fs.existsSync(dp) ? fs.statSync(dp) : null;
        if (!ds || ds.size !== ss.size || Math.floor(ds.mtimeMs) !== Math.floor(ss.mtimeMs)) {
          if (!dryRun) {
            fs.copyFileSync(sp, dp);
            try { fs.utimesSync(dp, ss.atime, ss.mtime); } catch {}
          }
          stats.copied++;
        } else {
          stats.skipped++;
        }
      }
    }
  };

  syncDir(srcDist, dstRoot, 0);

  if (!dryRun) {
    for (const reqFile of ["system.json", "warhammer-dbc.mjs", "styles/warhammer-dbc.css", "lang/ru.json"]) {
      const p = path.join(dstRoot, reqFile);
      if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
        throw new Error(`Post-deploy check failed: ${reqFile} missing or empty in ${dstRoot}`);
      }
    }
    const chunksDir = path.join(dstRoot, "chunks");
    if (!fs.existsSync(chunksDir) || !fs.readdirSync(chunksDir).some(f => f.startsWith("core-"))) {
      throw new Error(`Post-deploy check failed: core chunk missing in ${chunksDir}`);
    }
  }
  return stats;
}

async function cmdTestAffected(runAll = false) {
  const idx = syncIncremental();
  console.log(`[DEV-SHIP] Index synced (${idx.mode}: +${idx.updated} ~${idx.removed} files in ${idx.ms} ms)`);
  const { changedFiles, tests } = computeAffectedTestsFromGit();
  console.log(`[DEV-SHIP] Changed files (${changedFiles.length}): ${changedFiles.slice(0, 12).join(", ") || "(clean)"}`);
  if (runAll || (!tests.length && changedFiles.length > 0)) {
    console.log(`[DEV-SHIP] Running full test suite...`);
    runStep("Full Tests", process.execPath, ["--test", ...fs.readdirSync(path.join(ROOT, "tests")).filter(f => f.endsWith(".test.mjs")).map(f => path.join("tests", f))]);
    return;
  }
  if (!tests.length) {
    console.log("[DEV-SHIP] No changed source files requiring targeted tests.");
    return;
  }
  console.log(`[DEV-SHIP] Running ${tests.length} affected test file(s): ${tests.join(", ")}`);
  runStep("Affected Tests", process.execPath, ["--test", ...tests]);
}

async function cmdDeploy({ dest = DEFAULT_DEST, skipTests = false, dryRun = false, fast = false, cssOnly = false } = {}) {
  const tStart = Date.now();
  const changed = getGitChangedFiles();
  const hasRuntimeJsChange = changed.some(f =>
    f === "warhammer-dbc.mjs" || f === "critical-tables.mjs" || f.startsWith("module/") || f.startsWith("data/")
  );

  // Ultra-fast CSS + templates + lang deploy (~2-3s!)
  if (cssOnly || (fast && changed.length > 0 && !hasRuntimeJsChange)) {
    const modeLabel = cssOnly ? "CSS-ONLY" : "FAST (auto CSS/HBS/lang/assets)";
    console.log(`[DEV-SHIP] Mode: ${modeLabel} -> ${dest}`);
    runStep("UI Static Audit", process.execPath, ["tools/ui-audit.mjs"]);
    const tCss = Date.now();
    const prevCwd = process.cwd();
    process.chdir(ROOT);
    try {
      const cssStats = dryRun
        ? { outFiles: 0, verifiedTokenDefs: 0, dryRun: true }
        : buildOptimizedStyles(dest);
      console.log(`[DEV-SHIP] OK (${Date.now() - tCss} ms): CSS compiled directly to ${path.join(dest, "styles")} (${cssStats.outFiles} files, ${cssStats.verifiedTokenDefs} tokens verified)`);
    } finally {
      process.chdir(prevCwd);
    }
    const stats = { copied: 0, skipped: 0, removed: 0 };
    for (const sub of ["templates", "lang"]) {
      mirrorSubdirSafe(path.join(ROOT, sub), path.join(dest, sub), stats, { dryRun });
    }
    if (!cssOnly && changed.some(f => f.startsWith("assets/"))) {
      mirrorSubdirSafe(path.join(ROOT, "assets"), path.join(dest, "assets"), stats, { dryRun });
    }
    console.log(`\n[DEV-SHIP] ${dryRun ? "DRY-RUN " : ""}${modeLabel} DEPLOY COMPLETE in ${((Date.now() - tStart) / 1000).toFixed(1)}s -> ${dest}`);
    console.log(`  templates/lang/assets: copied=${stats.copied}, unchanged=${stats.skipped}, removed=${stats.removed}, preserved=[packs,chunks]`);
    return;
  }

  if (fast) {
    console.log(`[DEV-SHIP] Mode: FAST (incremental syntax + affected tests + build-release)`);
    checkChangedMjsSyntax(changed);
    runStep("Link Audit (assets)", process.execPath, ["tools/link-audit.mjs", "--strict", "--section", "assets"]);
    if (!skipTests) await cmdTestAffected(false);
  } else {
    runStep("Syntax Check", process.execPath, ["tools/check-syntax.mjs"]);
    runStep("Validate System", process.execPath, ["tools/validate-system.mjs"]);
    runStep("Link Audit (assets)", process.execPath, ["tools/link-audit.mjs", "--strict", "--section", "assets"]);
    if (!skipTests) await cmdTestAffected(false);
  }

  runStep("Build Release Bundle", process.execPath, ["tools/build-release.mjs"]);
  const distDir = path.join(ROOT, "dist", "warhammer-dbc");
  const st = mirrorDistSafe(distDir, dest, { dryRun });
  console.log(`\n[DEV-SHIP] ${dryRun ? "DRY-RUN " : ""}DEPLOY COMPLETE in ${((Date.now() - tStart) / 1000).toFixed(1)}s -> ${dest}`);
  console.log(`  copied=${st.copied}, unchanged=${st.skipped}, removed=${st.removed}, preserved=[${st.dirsPreserved.join(",")}]`);
}

async function cmdReleaseCheck(fullTests = false) {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  console.log("=== WARHAMMER-DBC RELEASE PRE-FLIGHT ===");
  console.log(`Local system.json version: ${manifest.version}`);
  console.log(`Local HEAD: ${capture("git", ["log", "-1", "--oneline"])}`);
  const dirty = capture("git", ["status", "--porcelain"]);
  const dirtyLines = dirty ? dirty.split(/\r?\n/).filter(Boolean) : [];
  console.log(`Uncommitted files: ${dirtyLines.length}`);
  if (dirtyLines.length) {
    for (const l of dirtyLines.slice(0, 15)) console.log(`  ${l}`);
    if (dirtyLines.length > 15) console.log(`  ... +${dirtyLines.length - 15} more`);
  }

  console.log("\nFetching remote refs...");
  capture("git", ["fetch", "--tags", "--quiet"]);
  const aheadBehind = capture("git", ["rev-list", "--left-right", "--count", "HEAD...@{u}"]);
  if (aheadBehind) {
    const [ahead, behind] = aheadBehind.split(/\s+/);
    console.log(`Branch sync vs upstream: ahead=${ahead}, behind=${behind}${Number(behind) > 0 ? "  <-- WARNING: PULL/MERGE UPSTREAM FIRST!" : ""}`);
  }
  const latestTag = capture("git", ["describe", "--tags", "--abbrev=0"]);
  console.log(`Latest git tag: ${latestTag || "(none)"}`);
  if (latestTag) {
    const logSince = capture("git", ["log", `${latestTag}..HEAD`, "--oneline"]);
    const commits = logSince ? logSince.split(/\r?\n/).filter(Boolean) : [];
    console.log(`Commits since ${latestTag}: ${commits.length}`);
    for (const c of commits.slice(0, 12)) console.log(`  - ${c}`);
  }

  const ghRel = capture("gh.cmd", ["release", "list", "--limit", "3"]) || capture("gh", ["release", "list", "--limit", "3"]);
  if (ghRel) {
    console.log("\nRecent GitHub Releases:");
    for (const line of ghRel.split(/\r?\n/)) console.log(`  ${line}`);
  }

  runStep("Syntax Check", process.execPath, ["tools/check-syntax.mjs"]);
  runStep("Validate System", process.execPath, ["tools/validate-system.mjs"]);
  runStep("Link Audit", process.execPath, ["tools/link-audit.mjs", "--max", "10"], { allowFail: true });
  if (fullTests) {
    await cmdTestAffected(true);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const [cmd = "release-check", ...args] = process.argv.slice(2);
  const destIdx = args.indexOf("--dest");
  const dest = destIdx >= 0 && args[destIdx + 1] ? path.resolve(args[destIdx + 1]) : DEFAULT_DEST;
  if (cmd === "test-affected") {
    await cmdTestAffected(args.includes("--all"));
  } else if (cmd === "deploy") {
    await cmdDeploy({
      dest,
      skipTests: args.includes("--skip-tests"),
      dryRun: args.includes("--dry-run"),
      fast: args.includes("--fast"),
      cssOnly: args.includes("--css-only")
    });
  } else if (cmd === "release-check") {
    await cmdReleaseCheck(args.includes("--full-tests"));
  } else {
    console.log("Usage: node tools/dev-ship.mjs <test-affected|deploy|release-check> [--fast|--css-only|--dry-run|--skip-tests]");
  }
}
