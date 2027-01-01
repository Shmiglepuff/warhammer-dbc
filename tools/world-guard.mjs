#!/usr/bin/env node
// tools/world-guard.mjs
// Safe Foundry VTT world snapshot, diff, integrity verification, restore, and live browser snapshot generator.
// Stores snapshots in `.tmp/world-snapshots/<world>/<timestamp>/` (gitignored, zero pollution).
//
// Commands:
//   node tools/world-guard.mjs list [--worlds-dir D:\Foundry\Data\worlds]
//   node tools/world-guard.mjs verify [--world deti-tenej-i-strashnyh-bed-whdbc]
//   node tools/world-guard.mjs snapshot [--world ...] [--label pre-sector-edit] [--keep 5]
//   node tools/world-guard.mjs prune [--world ...] [--keep 5]
//   node tools/world-guard.mjs diff <snapA> <snapB>
//   node tools/world-guard.mjs restore <snapDir> [--world ...] [--force]
//   node tools/world-guard.mjs emit-browser-snapshot

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");
const DEFAULT_WORLDS_DIR = process.env.FOUNDRY_WORLDS_DIR || "D:\\Foundry\\Data\\worlds";
const DEFAULT_WORLD = process.env.WHDBC_WORLD || "deti-tenej-i-strashnyh-bed-whdbc";
const SNAP_ROOT = path.join(ROOT, ".tmp", "world-snapshots");

function toPosix(p) { return String(p || "").replace(/\\/g, "/"); }

function sha256File(p) {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(p));
  return h.digest("hex").slice(0, 16);
}

function listLockFiles(worldDir) {
  const locks = [];
  const dataDir = path.join(worldDir, "data");
  if (!fs.existsSync(dataDir)) return locks;
  for (const ent of fs.readdirSync(dataDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const lp = path.join(dataDir, ent.name, "LOCK");
    if (fs.existsSync(lp)) {
      // Check if Foundry holds a lock (on Windows LOCK exists even when closed sometimes; try opening exclusive or report)
      let locked = false;
      try {
        const fd = fs.openSync(lp, "r+");
        fs.closeSync(fd);
      } catch {
        locked = true;
      }
      if (locked) locks.push(ent.name);
    }
  }
  return locks;
}

function walkDataFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkDataFiles(full, base, out);
    else if (ent.isFile()) out.push({ abs: full, rel: toPosix(path.relative(base, full)), name: ent.name });
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function cmdList(worldsDir) {
  console.log(`=== FOUNDRY WORLDS (${worldsDir}) ===`);
  if (fs.existsSync(worldsDir)) {
    for (const ent of fs.readdirSync(worldsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const wj = path.join(worldsDir, ent.name, "world.json");
      if (!fs.existsSync(wj)) continue;
      try {
        const d = JSON.parse(fs.readFileSync(wj, "utf8"));
        if (d.system === "warhammer-dbc") {
          console.log(`  * [warhammer-dbc v${d.systemVersion || "?"}] ${ent.name} — "${d.title}"`);
        }
      } catch {}
    }
  }
  console.log(`\n=== SAVED SNAPSHOTS (${SNAP_ROOT}) ===`);
  if (fs.existsSync(SNAP_ROOT)) {
    for (const w of fs.readdirSync(SNAP_ROOT)) {
      const wd = path.join(SNAP_ROOT, w);
      if (!fs.statSync(wd).isDirectory()) continue;
      const snaps = fs.readdirSync(wd).sort();
      console.log(`  ${w}: ${snaps.length} snapshot(s)`);
      for (const s of snaps.slice(-6)) console.log(`    - ${path.join(wd, s)}`);
    }
  } else {
    console.log("  (none yet)");
  }
}

function cmdVerify(worldsDir, worldId) {
  const worldDir = path.join(worldsDir, worldId);
  if (!fs.existsSync(worldDir)) throw new Error(`World not found: ${worldDir}`);
  const wjPath = path.join(worldDir, "world.json");
  const wj = JSON.parse(fs.readFileSync(wjPath, "utf8"));
  const activeLocks = listLockFiles(worldDir);
  const dataDir = path.join(worldDir, "data");
  const collections = [];
  if (fs.existsSync(dataDir)) {
    for (const ent of fs.readdirSync(dataDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const cdir = path.join(dataDir, ent.name);
      const files = fs.readdirSync(cdir);
      const bytes = files.reduce((acc, f) => {
        try { return acc + fs.statSync(path.join(cdir, f)).size; } catch { return acc; }
      }, 0);
      const valid = files.includes("CURRENT") && files.some(f => f.startsWith("MANIFEST-"));
      collections.push({ name: ent.name, files: files.length, kb: (bytes / 1024).toFixed(1), valid });
    }
  }
  console.log(`=== WORLD GUARD VERIFY: ${worldId} ===`);
  console.log(`Title: ${wj.title} | System: ${wj.system} v${wj.systemVersion} | Core: ${wj.coreVersion}`);
  console.log(`Active LevelDB OS Locks (Foundry running): ${activeLocks.length ? activeLocks.join(", ") : "NONE (safe for offline restore)"}`);
  console.log(`Collections (${collections.length}):`);
  for (const c of collections) {
    console.log(`  ${c.valid ? "[OK] " : "[BAD]"} ${c.name.padEnd(14)} ${String(c.files).padStart(3)} files  ${String(c.kb).padStart(9)} KB`);
  }
}

function pruneOldSnapshots(worldId, keep = 5) {
  const wd = path.join(SNAP_ROOT, worldId);
  if (!fs.existsSync(wd) || keep <= 0) return 0;
  const snaps = fs.readdirSync(wd)
    .filter(n => fs.statSync(path.join(wd, n)).isDirectory())
    .sort(); // ISO timestamp prefix -> chronological ascending
  let pruned = 0;
  while (snaps.length > keep) {
    const oldest = snaps.shift();
    fs.rmSync(path.join(wd, oldest), { recursive: true, force: true });
    pruned++;
  }
  return pruned;
}

function cmdSnapshot(worldsDir, worldId, label = "", keep = 5) {
  const worldDir = path.join(worldsDir, worldId);
  if (!fs.existsSync(worldDir)) throw new Error(`World not found: ${worldDir}`);
  const activeLocks = listLockFiles(worldDir);
  if (activeLocks.length) {
    console.warn(`[WORLD-GUARD] WARN: Foundry holds active LevelDB locks on [${activeLocks.join(", ")}]. Taking best-effort copy (skipping locked LOCK/LOG files).`);
  }
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const slug = label ? `${ts}_${label.replace(/[^a-zA-Z0-9_-]/g, "-")}` : ts;
  const snapDir = path.join(SNAP_ROOT, worldId, slug);
  fs.mkdirSync(snapDir, { recursive: true });

  const manifest = { worldId, timestamp: new Date().toISOString(), label, activeLocks, files: {} };
  // Copy world.json
  const wjSrc = path.join(worldDir, "world.json");
  if (fs.existsSync(wjSrc)) {
    fs.copyFileSync(wjSrc, path.join(snapDir, "world.json"));
    manifest.files["world.json"] = { size: fs.statSync(wjSrc).size, sha256: sha256File(wjSrc) };
  }
  // Copy data/
  const dataSrc = path.join(worldDir, "data");
  const dataDst = path.join(snapDir, "data");
  let copied = 0, skippedLocked = 0;
  for (const f of walkDataFiles(dataSrc)) {
    if (f.name === "LOCK" || f.name === "LOG" || f.name === "LOG.old") continue;
    const dst = path.join(dataDst, f.rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    try {
      fs.copyFileSync(f.abs, dst);
      manifest.files[`data/${f.rel}`] = { size: fs.statSync(dst).size, sha256: sha256File(dst) };
      copied++;
    } catch {
      skippedLocked++;
    }
  }
  fs.writeFileSync(path.join(snapDir, "snapshot-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  const pruned = pruneOldSnapshots(worldId, keep);
  console.log(`[WORLD-GUARD] Snapshot created: ${snapDir}`);
  console.log(`  copied=${copied} data files, skippedLocked=${skippedLocked}, prunedOld=${pruned} (keep=${keep})`);
}

function cmdDiff(snapA, snapB) {
  const mA = JSON.parse(fs.readFileSync(path.join(snapA, "snapshot-manifest.json"), "utf8"));
  const mB = JSON.parse(fs.readFileSync(path.join(snapB, "snapshot-manifest.json"), "utf8"));
  const all = new Set([...Object.keys(mA.files), ...Object.keys(mB.files)]);
  const added = [], removed = [], changed = [];
  for (const k of [...all].sort()) {
    if (!mA.files[k]) added.push(k);
    else if (!mB.files[k]) removed.push(k);
    else if (mA.files[k].sha256 !== mB.files[k].sha256) changed.push({ file: k, a: mA.files[k].size, b: mB.files[k].size });
  }
  console.log(`=== WORLD-GUARD DIFF ===\nA: ${snapA}\nB: ${snapB}`);
  console.log(`Added: ${added.length} | Removed: ${removed.length} | Changed: ${changed.length}`);
  for (const x of added.slice(0, 15)) console.log(`  [+] ${x}`);
  for (const x of removed.slice(0, 15)) console.log(`  [-] ${x}`);
  for (const x of changed.slice(0, 20)) console.log(`  [~] ${x.file} (${x.a} -> ${x.b} B)`);
}

function cmdRestore(snapDir, worldsDir, worldId, force = false) {
  const worldDir = path.join(worldsDir, worldId);
  if (!fs.existsSync(path.join(snapDir, "snapshot-manifest.json"))) {
    throw new Error(`Invalid snapshot dir (missing snapshot-manifest.json): ${snapDir}`);
  }
  const activeLocks = listLockFiles(worldDir);
  if (activeLocks.length && !force) {
    throw new Error(`Refusing restore: Foundry holds active locks [${activeLocks.join(", ")}]. Close Foundry first (or pass --force).`);
  }
  cmdSnapshot(worldsDir, worldId, "pre-restore-auto");
  const wjSnap = path.join(snapDir, "world.json");
  if (fs.existsSync(wjSnap)) fs.copyFileSync(wjSnap, path.join(worldDir, "world.json"));
  const dataSnap = path.join(snapDir, "data");
  const dataDst = path.join(worldDir, "data");
  fs.rmSync(dataDst, { recursive: true, force: true });
  fs.cpSync(dataSnap, dataDst, { recursive: true });
  console.log(`[WORLD-GUARD] Restored ${worldId} from ${snapDir}`);
}

function emitBrowserSnapshotJs() {
  return `(async () => {
  const s = {
    world: game.world.id,
    title: game.world.title,
    systemVersion: game.system.version,
    counts: {
      actors: game.actors.size,
      scenes: game.scenes.size,
      items: game.items.size,
      journals: game.journal.size,
      folders: game.folders.size,
      macros: game.macros.size
    },
    actorsByType: {},
    folders: game.folders.map(f => ({ id: f.id, type: f.type, name: f.name, parent: f.folder?.id || null })),
    scenes: game.scenes.map(sc => ({ id: sc.id, name: sc.name, active: sc.active, img: sc.background?.src || "", tokens: sc.tokens.size })),
    sectorSystems: game.actors.filter(a => a.type === "sectorSystem" || a.flags?.["warhammer-dbc"]?.sectorSystem).map(a => ({ id: a.id, name: a.name })),
    ships: game.actors.filter(a => a.type === "ship").map(a => ({ id: a.id, name: a.name })),
    missingActorImages: game.actors.filter(a => !a.img || a.img.includes("mystery-man")).map(a => a.name)
  };
  for (const a of game.actors) s.actorsByType[a.type] = (s.actorsByType[a.type] || 0) + 1;
  try {
    const atlas = game.settings.get("warhammer-dbc", "sectorAtlas");
    if (atlas) {
      s.sectorAtlas = {
        activeId: atlas.activeSectorId,
        sectors: (atlas.sectors || []).map(sec => ({
          id: sec.id, name: sec.name,
          systems: (sec.systems || []).length,
          webwayNodes: (sec.webway?.nodes || []).length,
          webwayEdges: (sec.webway?.edges || []).length
        }))
      };
    }
  } catch {}
  return s;
})()`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const [cmd = "list", ...args] = process.argv.slice(2);
  const getOpt = (flag, def) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : def;
  };
  const worldsDir = getOpt("--worlds-dir", DEFAULT_WORLDS_DIR);
  const worldId = getOpt("--world", DEFAULT_WORLD);

  const keep = Number(getOpt("--keep", "5")) || 5;

  if (cmd === "list") cmdList(worldsDir);
  else if (cmd === "verify") cmdVerify(worldsDir, worldId);
  else if (cmd === "snapshot") cmdSnapshot(worldsDir, worldId, getOpt("--label", ""), keep);
  else if (cmd === "prune") {
    const n = pruneOldSnapshots(worldId, keep);
    console.log(`[WORLD-GUARD] Pruned ${n} old snapshot(s) for ${worldId} (kept latest ${keep})`);
  }
  else if (cmd === "diff") cmdDiff(args[0], args[1]);
  else if (cmd === "restore") cmdRestore(args[0], worldsDir, worldId, args.includes("--force"));
  else if (cmd === "emit-browser-snapshot") console.log(emitBrowserSnapshotJs());
  else console.log("Usage: node tools/world-guard.mjs <list|verify|snapshot|prune|diff|restore|emit-browser-snapshot> [--world id] [--keep 5]");
}
