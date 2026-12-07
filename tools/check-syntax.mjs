// tools/check-syntax.mjs
// Быстрая проверка синтаксиса всех .mjs-файлов системы через node --check.
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = process.cwd();
const files = [];

const SKIP_DIRS = new Set([
  "dist",
  "build",
  "out",
  "node_modules",
  ".git",
  "graphify-out",
  ".tmp",
  "_audit_backup",
  ".claude",
  ".kimi-temp",
  ".kimi-tmp",
  "_agent-inbox"
]);

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.name.endsWith(".mjs")) files.push(full);
  }
}

walk(root);

const CONCURRENCY = 16;
let idx = 0;
let errors = 0;

async function worker() {
  while (idx < files.length) {
    const file = files[idx++];
    try {
      await execFileAsync(process.execPath, ["--check", file]);
    } catch (err) {
      errors++;
      console.error(`SYNTAX ERROR: ${path.relative(root, file)}\n${err.stderr || err.message}`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
console.log(`Checked ${files.length} .mjs files: ${errors} errors.`);
if (errors > 0) process.exit(1);
