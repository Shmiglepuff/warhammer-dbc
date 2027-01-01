#!/usr/bin/env node
// tools/dbc-map.mjs
// Fast local SQLite architecture, symbol, dependency, and cross-layer indexer for warhammer-dbc.
// Uses Node 24 built-in `node:sqlite` (zero external dependencies). Stores index in `.tmp/dbc-index.db`.
// Features automatic incremental sync (~50ms!) whenever source files change on disk.
//
// Commands:
//   node tools/dbc-map.mjs build                    # Full rebuild of .tmp/dbc-index.db (~1.4s)
//   node tools/dbc-map.mjs sync                     # Incremental refresh of only modified/added/deleted files (~50ms)
//   node tools/dbc-map.mjs find <query> [--canon]   # Cross-layer trace (+optional doombc_canon.db)
//   node tools/dbc-map.mjs deps <rel-file>          # Forward imports, reverse blast-radius, and affected tests
//   node tools/dbc-map.mjs feature <subsystem>      # Full file/hook/template/CSS map of a subsystem
//   node tools/dbc-map.mjs affected                 # Compute affected test files for current git modified files
//   node tools/dbc-map.mjs stats                    # Summary of indexed codebase

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");
export const DB_PATH = path.join(ROOT, ".tmp", "dbc-index.db");
const SCHEMA_VERSION = "2";
const DEFAULT_CANON_DB = process.env.DOOMBC_CANON_DB
  || "C:\\Users\\Kamen\\.gemini\\antigravity\\brain\\59bcb06e-8a6d-4662-8259-a4ee1e17c725\\scratch\\throne_build\\qa\\doombc_canon.db";

const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", ".tmp", "packs", "graphify-out",
  "_audit_backup", "books", "assets"
]);

function toPosix(p) { return String(p || "").replace(/\\/g, "/"); }
function relPath(abs) { return toPosix(path.relative(ROOT, abs)); }

function classifySubsystem(rel) {
  const p = rel.toLowerCase();
  if (p.includes("necron") || p.includes("aeternum") || p.includes("cryptek")) return "necrons";
  if (p.includes("loyalist") || p.includes("throne") || p.includes("faith") || p.includes("saint")) return "loyalists";
  if (p.includes("aeldari") || p.includes("drukhari") || p.includes("haemoncul") || p.includes("webway") || p.includes("commorragh")) return "aeldari";
  if (p.includes("nightlord") || p.includes("night-lord")) return "nightlords";
  if (p.includes("chargen")) return "chargen";
  if (p.includes("sector") || p.includes("planet") || p.includes("starsys")) return "sector";
  if (p.includes("veil") || p.includes("tarot") || p.includes("ritual") || p.includes("defile")) return "veil";
  if (p.includes("battle-hq") || p.includes("command-console") || p.includes("rig-")) return "battle-hq";
  if (p.includes("scene-nexus") || p.includes("relations")) return "nexus-relations";
  if (p.includes("ship")) return "ship";
  if (p.includes("vehicle")) return "vehicle";
  if (p.includes("combat") || p.includes("automation")) return "combat";
  if (p.includes("elite")) return "elites";
  if (p.includes("sheet")) return "sheets";
  if (p.includes("seed") || p.includes("libraries")) return "seed";
  if (p.startsWith("styles/")) return "styles";
  if (p.startsWith("templates/")) return "templates";
  if (p.startsWith("tests/")) return "tests";
  if (p.startsWith("tools/")) return "tools";
  return "core";
}

function walkSourceFiles(rootDir = ROOT) {
  const out = [];
  const exts = new Set([".mjs", ".hbs", ".css", ".json"]);
  const stack = [rootDir];
  while (stack.length) {
    const cur = stack.pop();
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) stack.push(path.join(cur, ent.name));
      } else if (exts.has(path.extname(ent.name))) {
        out.push(path.join(cur, ent.name));
      }
    }
  }
  return out.sort();
}

function buildLineLookup(txt) {
  const nl = [];
  for (let i = 0; i < txt.length; i++) if (txt.charCodeAt(i) === 10) nl.push(i);
  return (idx) => {
    let lo = 0, hi = nl.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (nl[mid] < idx) lo = mid + 1; else hi = mid;
    }
    return lo + 1;
  };
}

const IMP_RE = /(?:from\s+|import\s+|import\s*\(\s*)["'](\.[^"']+)["']/g;
const EXPORT_RE = /^\s*export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm;
const HOOK_RE = /Hooks\.(?:on|once)\s*\(\s*["']([^"']+)["']/g;
const FLAG_RE = /(?:getFlag|setFlag|unsetFlag)\s*\(\s*["']warhammer-dbc["']\s*,\s*["']([^"']+)["']/g;
const SETTING_RE = /game\.settings\.(?:register|get|set)\s*\(\s*["']warhammer-dbc["']\s*,\s*["']([^"']+)["']/g;
const TPL_REF_RE = /systems\/warhammer-dbc\/(templates\/[A-Za-z0-9_./-]+\.hbs)/g;
const ACT_RE = /\bdata-(action|ncr|cmd|tab|cg-act|sec-act)\s*=\s*["']([A-Za-z0-9_.:-]+)["']/g;
const CSS_IMP_RE = /@import\s+(?:url\()?["']([^"')]+)["']\)?\s*;/g;
const CSS_TOK_RE = /^\s*(--[a-z0-9-]+)\s*:\s*([^;}{]+);/gm;
const ENT_NAME_RE = /\bname\s*:\s*["']([^"'\n]{3,90})["']/g;

function indexSingleFile(abs, rel, mtimeMs, stmts) {
  const ext = path.extname(abs);
  const raw = fs.readFileSync(abs, "utf8");
  const lineOf = buildLineLookup(raw);
  const lines = raw.split("\n").length;
  const bytes = Buffer.byteLength(raw, "utf8");
  stmts.insFile.run(rel, ext, classifySubsystem(rel), lines, bytes, Math.floor(mtimeMs));

  const dir = path.dirname(abs);
  if (ext === ".mjs") {
    for (const m of raw.matchAll(IMP_RE)) stmts.insEdge.run(rel, relPath(path.resolve(dir, m[1])), "import", lineOf(m.index));
    for (const m of raw.matchAll(TPL_REF_RE)) stmts.insEdge.run(rel, m[1], "template", lineOf(m.index));
    for (const m of raw.matchAll(EXPORT_RE)) stmts.insSym.run(rel, lineOf(m.index), "export", m[1], "");
    for (const m of raw.matchAll(HOOK_RE)) stmts.insSym.run(rel, lineOf(m.index), "hook", m[1], "");
    for (const m of raw.matchAll(FLAG_RE)) stmts.insSym.run(rel, lineOf(m.index), "flag", m[1], "");
    for (const m of raw.matchAll(SETTING_RE)) stmts.insSym.run(rel, lineOf(m.index), "setting", m[1], "");
    for (const m of raw.matchAll(ACT_RE)) stmts.insSym.run(rel, lineOf(m.index), "ui-action", `data-${m[1]}=${m[2]}`, "");
    if (rel.startsWith("module/constants/") || rel.startsWith("module/seed/")) {
      for (const m of raw.matchAll(ENT_NAME_RE)) stmts.insSym.run(rel, lineOf(m.index), "entity", m[1], "");
    }
  } else if (ext === ".hbs") {
    for (const m of raw.matchAll(ACT_RE)) stmts.insSym.run(rel, lineOf(m.index), "ui-action", `data-${m[1]}=${m[2]}`, "");
    for (const m of raw.matchAll(/\{\{>\s*["']?systems\/warhammer-dbc\/(templates\/[^"'\s}]+)/g)) {
      stmts.insEdge.run(rel, m[1], "partial", lineOf(m.index));
    }
  } else if (ext === ".css") {
    for (const m of raw.matchAll(CSS_IMP_RE)) stmts.insEdge.run(rel, relPath(path.resolve(dir, m[1])), "css-import", lineOf(m.index));
    for (const m of raw.matchAll(CSS_TOK_RE)) stmts.insSym.run(rel, lineOf(m.index), "css-token", m[1], m[2].trim().slice(0, 60));
  } else if (rel === "lang/ru.json") {
    try {
      const walkJson = (obj, pfx = "") => {
        for (const [k, v] of Object.entries(obj || {})) {
          const full = pfx ? `${pfx}.${k}` : k;
          if (v && typeof v === "object" && !Array.isArray(v)) walkJson(v, full);
          else stmts.insSym.run(rel, 1, "i18n", full, String(v ?? "").slice(0, 80));
        }
      };
      walkJson(JSON.parse(raw));
    } catch {}
  }
}

export function buildIndex(rootDir = ROOT, dbPath = DB_PATH) {
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode=OFF;
    PRAGMA synchronous=OFF;
    CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
    INSERT INTO meta VALUES ('schema', '${SCHEMA_VERSION}');
    CREATE TABLE files (
      path TEXT PRIMARY KEY,
      ext TEXT,
      subsystem TEXT,
      lines INTEGER,
      bytes INTEGER,
      mtime_ms INTEGER
    );
    CREATE TABLE edges (
      src TEXT,
      dst TEXT,
      kind TEXT,
      line INTEGER
    );
    CREATE INDEX idx_edges_src ON edges(src);
    CREATE INDEX idx_edges_dst ON edges(dst);
    CREATE TABLE symbols (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file TEXT,
      line INTEGER,
      kind TEXT,
      name TEXT,
      detail TEXT
    );
    CREATE INDEX idx_sym_name ON symbols(name);
    CREATE INDEX idx_sym_kind ON symbols(kind);
    CREATE INDEX idx_sym_file ON symbols(file);
  `);

  const stmts = {
    insFile: db.prepare("INSERT OR REPLACE INTO files VALUES (?, ?, ?, ?, ?, ?)"),
    insEdge: db.prepare("INSERT INTO edges VALUES (?, ?, ?, ?)"),
    insSym: db.prepare("INSERT INTO symbols (file, line, kind, name, detail) VALUES (?, ?, ?, ?, ?)")
  };

  const files = walkSourceFiles(rootDir);
  db.exec("BEGIN");
  for (const abs of files) {
    const st = fs.statSync(abs);
    indexSingleFile(abs, relPath(abs), st.mtimeMs, stmts);
  }
  db.exec("COMMIT");

  const stats = {
    mode: "full",
    files: db.prepare("SELECT COUNT(*) c FROM files").get().c,
    edges: db.prepare("SELECT COUNT(*) c FROM edges").get().c,
    symbols: db.prepare("SELECT COUNT(*) c FROM symbols").get().c,
    updated: files.length,
    removed: 0,
    ms: Date.now() - t0,
    dbPath: toPosix(dbPath)
  };
  db.close();
  return stats;
}

/** Incrementally re-indexes ONLY added, modified (mtime/size changed), or deleted files (~30-80ms). */
export function syncIncremental(rootDir = ROOT, dbPath = DB_PATH) {
  if (!fs.existsSync(dbPath)) return buildIndex(rootDir, dbPath);
  const t0 = Date.now();
  let db;
  try {
    db = new DatabaseSync(dbPath);
    const meta = db.prepare("SELECT v FROM meta WHERE k='schema'").get();
    if (!meta || meta.v !== SCHEMA_VERSION) {
      db.close();
      return buildIndex(rootDir, dbPath);
    }
  } catch {
    if (db) try { db.close(); } catch {}
    return buildIndex(rootDir, dbPath);
  }

  const existing = new Map();
  for (const r of db.prepare("SELECT path, bytes, mtime_ms FROM files").all()) {
    existing.set(r.path, r);
  }

  const onDisk = walkSourceFiles(rootDir);
  const seen = new Set();
  const toUpdate = [];
  for (const abs of onDisk) {
    const rel = relPath(abs);
    seen.add(rel);
    const st = fs.statSync(abs);
    const prev = existing.get(rel);
    if (!prev || prev.mtime_ms !== Math.floor(st.mtimeMs) || prev.bytes !== st.size) {
      toUpdate.push({ abs, rel, mtimeMs: st.mtimeMs });
    }
  }
  const toRemove = [];
  for (const k of existing.keys()) if (!seen.has(k)) toRemove.push(k);

  if (toUpdate.length || toRemove.length) {
    const delFile = db.prepare("DELETE FROM files WHERE path = ?");
    const delEdges = db.prepare("DELETE FROM edges WHERE src = ?");
    const delSyms = db.prepare("DELETE FROM symbols WHERE file = ?");
    const stmts = {
      insFile: db.prepare("INSERT OR REPLACE INTO files VALUES (?, ?, ?, ?, ?, ?)"),
      insEdge: db.prepare("INSERT INTO edges VALUES (?, ?, ?, ?)"),
      insSym: db.prepare("INSERT INTO symbols (file, line, kind, name, detail) VALUES (?, ?, ?, ?, ?)")
    };
    db.exec("BEGIN");
    for (const rel of toRemove) {
      delFile.run(rel); delEdges.run(rel); delSyms.run(rel);
    }
    for (const item of toUpdate) {
      delEdges.run(item.rel); delSyms.run(item.rel);
      indexSingleFile(item.abs, item.rel, item.mtimeMs, stmts);
    }
    db.exec("COMMIT");
  }

  const stats = {
    mode: "incremental",
    files: seen.size,
    updated: toUpdate.length,
    removed: toRemove.length,
    ms: Date.now() - t0,
    dbPath: toPosix(dbPath)
  };
  db.close();
  return stats;
}

function openIndex(autoSync = true) {
  if (autoSync) syncIncremental();
  else if (!fs.existsSync(DB_PATH)) buildIndex();
  return new DatabaseSync(DB_PATH, { readOnly: true });
}

export function computeDeps(targetRel, maxDepth = 4, { autoSync = true } = {}) {
  const db = openIndex(autoSync);
  const norm = toPosix(targetRel).replace(/^\.\//, "");
  let target = norm;
  const exact = db.prepare("SELECT path FROM files WHERE path = ?").get(norm);
  if (!exact) {
    const match = db.prepare("SELECT path FROM files WHERE path LIKE ? ORDER BY length(path) LIMIT 1").get(`%${norm}`);
    if (match) target = match.path;
  }

  const forward = db.prepare("SELECT dst, kind, line FROM edges WHERE src = ? ORDER BY line").all(target);
  const directRev = db.prepare("SELECT src, kind, line FROM edges WHERE dst = ? ORDER BY src").all(target);

  const visited = new Set([target]);
  let frontier = [target];
  const transitive = new Map();
  for (let d = 1; d <= maxDepth && frontier.length; d++) {
    const next = [];
    for (const f of frontier) {
      for (const r of db.prepare("SELECT src FROM edges WHERE dst = ?").all(f)) {
        if (!visited.has(r.src)) {
          visited.add(r.src);
          transitive.set(r.src, d);
          next.push(r.src);
        }
      }
    }
    frontier = next;
  }

  const tests = [...transitive.keys()].filter(f => f.startsWith("tests/")).sort();
  if (target.startsWith("tests/")) tests.unshift(target);
  const base = path.basename(target, path.extname(target));
  if (base.length >= 4) {
    for (const r of db.prepare("SELECT path FROM files WHERE path LIKE 'tests/%' AND path LIKE ?").all(`%${base}%`)) {
      if (!tests.includes(r.path)) tests.push(r.path);
    }
  }
  db.close();
  return {
    target,
    forward,
    directReverse: directRev,
    transitiveCount: transitive.size,
    affectedTests: [...new Set(tests)].sort()
  };
}

export function computeAffectedTestsFromGit(rootDir = ROOT) {
  syncIncremental(rootDir);
  let out = "";
  try {
    out = execFileSync("git", ["status", "--porcelain"], { cwd: rootDir, encoding: "utf8" });
  } catch {
    return { changedFiles: [], tests: [] };
  }
  const changed = out
    .split(/\r?\n/)
    .map(l => l.slice(3).trim().replace(/^"|"$/g, ""))
    .filter(Boolean)
    .map(toPosix);

  const testSet = new Set();
  for (const f of changed) {
    if (f.startsWith("tests/") && f.endsWith(".test.mjs")) {
      testSet.add(f);
      continue;
    }
    const dep = computeDeps(f, 5, { autoSync: false });
    for (const t of dep.affectedTests) testSet.add(t);
  }
  return { changedFiles: changed, tests: [...testSet].sort() };
}

function cmdFind(query, { canon = false, limit = 30, autoSync = true } = {}) {
  const db = openIndex(autoSync);
  const q = String(query || "").trim();
  const like = `%${q}%`;
  const files = db.prepare("SELECT path, subsystem, lines FROM files WHERE path LIKE ? ORDER BY path LIMIT 20").all(like);
  const syms = db.prepare("SELECT file, line, kind, name, detail FROM symbols WHERE name LIKE ? OR detail LIKE ? ORDER BY kind, file LIMIT ?").all(like, like, limit);

  console.log(`=== DBC-MAP FIND: "${q}" ===`);
  if (files.length) {
    console.log(`\nFiles (${files.length}):`);
    for (const f of files) console.log(`  [${f.subsystem}] ${f.path} (${f.lines} L)`);
  }
  if (syms.length) {
    console.log(`\nSymbols / Entities / UI-Actions (${syms.length}):`);
    for (const s of syms) console.log(`  [${s.kind}] ${s.name}${s.detail ? ` = ${s.detail}` : ""}  @ ${s.file}:${s.line}`);
  }
  if (!files.length && !syms.length) {
    console.log("  No exact matches in index.");
  }
  db.close();

  if (canon && fs.existsSync(DEFAULT_CANON_DB)) {
    try {
      const cdb = new DatabaseSync(DEFAULT_CANON_DB, { readOnly: true });
      const hits = cdb.prepare(
        "SELECT pack, name, book, item_type, availability, dmg, pen, tier FROM entities WHERE name LIKE ? OR en_lower LIKE ? OR ru_lower LIKE ? LIMIT 10"
      ).all(like, like.toLowerCase(), like.toLowerCase());
      if (hits.length) {
        console.log(`\nDoomBC Canon DB (${hits.length}):`);
        for (const h of hits) {
          console.log(`  [${h.book}/${h.item_type}] ${h.name}${h.dmg ? ` | ${h.dmg} Pen ${h.pen}` : ""}${h.tier ? ` | T${h.tier}` : ""}`);
        }
      }
      cdb.close();
    } catch {}
  }
}

function cmdFeature(sub, autoSync = true) {
  const db = openIndex(autoSync);
  const rows = db.prepare("SELECT path, ext, lines FROM files WHERE subsystem = ? ORDER BY ext, path").all(sub);
  if (!rows.length) {
    const subs = db.prepare("SELECT subsystem, COUNT(*) c FROM files GROUP BY subsystem ORDER BY c DESC").all();
    console.log(`Unknown subsystem "${sub}". Available:`, subs.map(s => `${s.subsystem}(${s.c})`).join(", "));
    db.close();
    return;
  }
  const byExt = {};
  for (const r of rows) (byExt[r.ext] ||= []).push(r);
  console.log(`=== SUBSYSTEM: ${sub} (${rows.length} files) ===`);
  for (const [ext, list] of Object.entries(byExt)) {
    console.log(`\n${ext} (${list.length}):`);
    for (const r of list.slice(0, 30)) console.log(`  ${r.path} (${r.lines} L)`);
    if (list.length > 30) console.log(`  ... +${list.length - 30} more`);
  }
  const hooks = db.prepare("SELECT DISTINCT name, file FROM symbols WHERE kind='hook' AND file IN (SELECT path FROM files WHERE subsystem=?) LIMIT 20").all(sub);
  if (hooks.length) {
    console.log(`\nHooks (${hooks.length}):`);
    for (const h of hooks) console.log(`  ${h.name} @ ${h.file}`);
  }
  db.close();
}

function cmdStats(autoSync = true) {
  const db = openIndex(autoSync);
  const total = db.prepare("SELECT COUNT(*) f, SUM(lines) l, SUM(bytes) b FROM files").get();
  const edges = db.prepare("SELECT kind, COUNT(*) c FROM edges GROUP BY kind ORDER BY c DESC").all();
  const syms = db.prepare("SELECT kind, COUNT(*) c FROM symbols GROUP BY kind ORDER BY c DESC").all();
  const subs = db.prepare("SELECT subsystem, COUNT(*) c, SUM(lines) l FROM files GROUP BY subsystem ORDER BY c DESC").all();
  console.log(`=== DBC-MAP STATS ===`);
  console.log(`Files: ${total.f} | Lines: ${total.l} | Size: ${(total.b / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Edges: ${edges.map(e => `${e.kind}=${e.c}`).join(", ")}`);
  console.log(`Symbols: ${syms.map(s => `${s.kind}=${s.c}`).join(", ")}`);
  console.log("\nSubsystems:");
  for (const s of subs) console.log(`  ${s.subsystem.padEnd(18)} ${String(s.c).padStart(4)} files  ${String(s.l).padStart(7)} lines`);
  db.close();
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const [cmd = "stats", ...rest] = process.argv.slice(2);
  const autoSync = !rest.includes("--no-sync");
  if (cmd === "build") {
    const st = buildIndex();
    console.log(`[DBC-MAP] Full rebuild: ${st.files} files, ${st.edges} edges, ${st.symbols} symbols in ${st.ms} ms -> ${st.dbPath}`);
  } else if (cmd === "sync") {
    const st = syncIncremental();
    console.log(`[DBC-MAP] Sync (${st.mode}): ${st.files} files (+${st.updated} updated, -${st.removed} removed) in ${st.ms} ms`);
  } else if (cmd === "find") {
    const canon = rest.includes("--canon");
    const q = rest.filter(a => !a.startsWith("--")).join(" ");
    cmdFind(q, { canon, autoSync });
  } else if (cmd === "deps") {
    const dep = computeDeps(rest.find(a => !a.startsWith("--")) || "", 4, { autoSync });
    console.log(`=== DEPS: ${dep.target} ===`);
    console.log(`Forward (${dep.forward.length}):`);
    for (const f of dep.forward.slice(0, 25)) console.log(`  -> [${f.kind}] ${f.dst} (L${f.line})`);
    console.log(`Direct Reverse (${dep.directReverse.length}) | Transitive Blast Radius: ${dep.transitiveCount} files`);
    for (const r of dep.directReverse.slice(0, 25)) console.log(`  <- [${r.kind}] ${r.src} (L${r.line})`);
    console.log(`Affected Tests (${dep.affectedTests.length}):`);
    for (const t of dep.affectedTests) console.log(`  * ${t}`);
  } else if (cmd === "feature") {
    cmdFeature(rest.find(a => !a.startsWith("--")) || "", autoSync);
  } else if (cmd === "affected") {
    const res = computeAffectedTestsFromGit();
    console.log(`Changed files (${res.changedFiles.length}):`, res.changedFiles.join(", ") || "(clean)");
    console.log(`Affected tests (${res.tests.length}):`, res.tests.join(", ") || "(none)");
  } else {
    cmdStats(autoSync);
  }
}
