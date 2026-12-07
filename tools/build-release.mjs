// tools/build-release.mjs
// Собирает чистый релизный каталог Foundry (dist/warhammer-dbc) без books/,
// _audit_backup/, tests/, .tmp/ и служебного мусора.
// Оптимизация под Radmin VPN и быстрое открытие окон:
//  • разворачивает все 98 @import из styles/warhammer-dbc.css в ОДИН файл (99 → 2 HTTP-запроса);
//  • вырезает неиспользуемые --c-*/--cr-* токены из tokens.css (меньше нагрузка на StyleResolver);
//  • безопасно минифицирует итоговый CSS без потери качества и с пересчётом всех url(...).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const root = process.cwd();
const outDir = path.join(root, "dist", "warhammer-dbc");

const ALLOW_FILES = ["system.json", "warhammer-dbc.mjs", "critical-tables.mjs"];
const ALLOW_DIRS = ["module", "templates", "lang", "packs", "assets"];
const SKIP_DIRS = new Set(["books", "_audit_backup", "tests", "tools", "graphify-out", ".git", ".tmp", ".claude", ".kimi-temp", ".kimi-tmp", "_agent-inbox", "dist", "node_modules"]);
const TOKEN_RE = /--(?:c|cr)-[a-z0-9-]+/g;
const TOKEN_DECL_RE = /(--(?:c|cr)-[a-z0-9-]+)\s*:\s*([^;{}]+)(?:;|(?=\}))/g;
const TOKEN_VAR_RE = /var\(\s*(--(?:c|cr)-[a-z0-9-]+)(?:\s*,|\s*\))/g;

function dirSize(dir) {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  let bytes = 0, files = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const sub = dirSize(p);
      bytes += sub.bytes;
      files += sub.files;
    } else {
      bytes += fs.statSync(p).size;
      files++;
    }
  }
  return { bytes, files };
}

const EPHEMERAL_PACK_FILES = new Set(["LOCK", "LOG", "LOG.old"]);

function copyDir(src, dst, { skipEphemeralPacks = false } = {}) {
  fs.mkdirSync(dst, { recursive: true });
  let bytes = 0, files = 0;
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const sp = path.join(src, ent.name);
    const dp = path.join(dst, ent.name);
    if (ent.isDirectory()) {
      const sub = copyDir(sp, dp, { skipEphemeralPacks });
      bytes += sub.bytes;
      files += sub.files;
    } else {
      if (skipEphemeralPacks && EPHEMERAL_PACK_FILES.has(ent.name)) continue;
      fs.copyFileSync(sp, dp);
      bytes += fs.statSync(sp).size;
      files++;
    }
  }
  return { bytes, files };
}

function walkFiles(dir, ext = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(p, ext));
    else if (!ext || p.endsWith(ext)) out.push(p);
  }
  return out;
}

/** Удаляет CSS-комментарии /* ... *\/ с сохранением строковых литералов ("...", '...'). */
export function stripCssComments(css) {
  let out = "";
  const n = css.length;
  let i = 0;
  let quote = "";
  while (i < n) {
    const ch = css[i];
    const next = css[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\" && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(css[i] === "*" && css[i + 1] === "/")) {
        if (css[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Собирает множество всех реально используемых --c- и --cr- токенов по всему проекту. */
export function collectUsedColorTokens(baseDir = root) {
  const used = new Set();
  const tokensPath = path.join(baseDir, "styles", "themes", "tokens.css");
  const rootMjs = ALLOW_FILES
    .filter(f => f.endsWith(".mjs"))
    .map(f => path.join(baseDir, f))
    .filter(f => fs.existsSync(f));
  const scanFiles = [
    ...walkFiles(path.join(baseDir, "styles"), ".css").filter(f => path.resolve(f) !== path.resolve(tokensPath)),
    ...walkFiles(path.join(baseDir, "templates"), ".hbs"),
    ...walkFiles(path.join(baseDir, "module"), ".mjs"),
    ...rootMjs
  ];
  for (const f of scanFiles) {
    const raw = fs.readFileSync(f, "utf8");
    const src = f.endsWith(".css") ? stripCssComments(raw) : raw;
    for (const m of src.matchAll(TOKEN_RE)) used.add(m[0]);
  }
  // Транзитивно сохраняем токены, на которые ссылаются правые части var(--c-*/--cr-*) внутри tokens.css.
  if (fs.existsSync(tokensPath)) {
    const tokensSrc = stripCssComments(fs.readFileSync(tokensPath, "utf8"));
    const deps = new Map();
    for (const m of tokensSrc.matchAll(TOKEN_DECL_RE)) {
      const name = m[1];
      const rhs = m[2];
      for (const r of rhs.matchAll(TOKEN_RE)) {
        if (r[0] === name) continue;
        if (!deps.has(name)) deps.set(name, new Set());
        deps.get(name).add(r[0]);
      }
    }
    const queue = [...used];
    while (queue.length) {
      const cur = queue.pop();
      const children = deps.get(cur);
      if (!children) continue;
      for (const child of children) {
        if (!used.has(child)) {
          used.add(child);
          queue.push(child);
        }
      }
    }
  }
  return used;
}

/** Переписывает относительные url(...) из подпапки CSS относительно styles/. */
export function rewriteRelativeUrls(css, relDirPosix) {
  if (!relDirPosix || relDirPosix === ".") return css;
  return css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (full, q, raw) => {
    const trimmed = raw.trim();
    if (!trimmed || /^(?:data:|https?:|\/\/|\/|#)/i.test(trimmed)) return full;
    const rewritten = path.posix.normalize(path.posix.join(relDirPosix, trimmed));
    return `url(${q}${rewritten}${q})`;
  });
}

/** Удаляет неиспользуемые --c- и --cr- объявления из tokens.css (ускоряет наследование :root в Chromium). */
export function pruneUnusedTokens(css, usedTokens) {
  let pruned = 0;
  const out = css.replace(/^\s*(--(?:c|cr)-[a-z0-9-]+)\s*:[^;]+;\s*$/gm, (line, name) => {
    if (usedTokens.has(name)) return line;
    pruned++;
    return "";
  });
  return { css: out, pruned };
}

/**
 * Проверяет, что в собранных CSS-бандлах нет ни одной ссылки var(--c-* / --cr-*),
 * для которой отсутствует объявление в итоговом CSS.
 */
export function verifyBundledTokens(bundledCssByFile) {
  const defined = new Set();
  for (const css of Object.values(bundledCssByFile)) {
    const clean = stripCssComments(String(css || ""));
    for (const m of clean.matchAll(TOKEN_DECL_RE)) defined.add(m[1]);
  }
  const missing = [];
  const seen = new Set();
  for (const [fileName, css] of Object.entries(bundledCssByFile)) {
    const clean = stripCssComments(String(css || ""));
    for (const m of clean.matchAll(TOKEN_VAR_RE)) {
      const tok = m[1];
      if (!defined.has(tok)) {
        const key = `${fileName}:${tok}`;
        if (!seen.has(key)) {
          seen.add(key);
          missing.push({ file: fileName, token: tok });
        }
      }
    }
  }
  return { definedCount: defined.size, missing };
}

/**
 * Безопасная минификация CSS: сохраняет все строковые литералы ("...", '...'),
 * пробелы в calc()/color-mix()/медиа-запросах и селекторах потомков; убирает
 * комментарии и лишние пробелы вокруг { } ; ( ).
 */
export function minifyCssSafe(css) {
  const parts = [];
  let i = 0;
  const n = css.length;
  let quote = "";
  let inSpace = false;
  let lastCh = "";

  const pushCh = ch => { parts.push(ch); lastCh = ch; };

  while (i < n) {
    const ch = css[i];
    const next = css[i + 1];

    if (quote) {
      pushCh(ch);
      if (ch === "\\" && i + 1 < n) {
        pushCh(next);
        i += 2;
        continue;
      }
      if (ch === quote) quote = "";
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      if (inSpace && parts.length && !"{};(,".includes(lastCh)) pushCh(" ");
      inSpace = false;
      quote = ch;
      pushCh(ch);
      i++;
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(css[i] === "*" && css[i + 1] === "/")) i++;
      i += 2;
      inSpace = true;
      continue;
    }

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === "\f") {
      inSpace = true;
      i++;
      continue;
    }

    if (ch === "{" || ch === "}" || ch === ";" || ch === ")") {
      if (ch === "}" && lastCh === ";") parts.pop();
      inSpace = false;
      pushCh(ch);
      i++;
      continue;
    }

    if (inSpace && parts.length && !"{};(,".includes(lastCh)) {
      pushCh(" ");
    }
    inSpace = false;
    pushCh(ch);
    i++;
  }
  return parts.join("").trim();
}

/** Рекурсивно склеивает @import внутри entryCss относительно stylesDir. */
export function bundleCssEntry(entryFile, stylesDir, usedTokens, stats, visited = new Set()) {
  const full = path.resolve(entryFile);
  if (visited.has(full)) return "";
  visited.add(full);
  stats.sourceFiles++;
  let raw = fs.readFileSync(full, "utf8");
  stats.sourceBytes += Buffer.byteLength(raw);

  // Удаляем CSS-комментарии /* ... */ ДО разбора @import и обрезки токенов,
  // чтобы закомментированные /* @import "old.css"; */ никогда не бандлились и не ломали сборку.
  raw = stripCssComments(raw);

  if (full.endsWith(path.join("themes", "tokens.css")) && usedTokens) {
    const res = pruneUnusedTokens(raw, usedTokens);
    raw = res.css;
    stats.prunedTokenDecls += res.pruned;
  }

  const fileDir = path.dirname(full);
  const relDirPosix = path.relative(stylesDir, fileDir).split(path.sep).join("/");

  const importRe = /@import\s+(?:url\(\s*(['"]?)([^)'"]+)\1\s*\)|(['"])([^'"]+)\3)\s*;/g;
  let result = "";
  let lastIdx = 0;
  let m;
  while ((m = importRe.exec(raw))) {
    const chunk = raw.slice(lastIdx, m.index);
    if (chunk) result += rewriteRelativeUrls(chunk, relDirPosix);
    const targetRel = m[2] || m[4];
    const targetFull = path.resolve(fileDir, targetRel);
    if (!fs.existsSync(targetFull)) {
      throw new Error(`Missing CSS @import target: ${targetRel} (from ${path.relative(root, full)})`);
    }
    result += "\n" + bundleCssEntry(targetFull, stylesDir, usedTokens, stats, visited) + "\n";
    lastIdx = importRe.lastIndex;
  }
  const tail = raw.slice(lastIdx);
  if (tail) result += rewriteRelativeUrls(tail, relDirPosix);
  return result;
}

function buildOptimizedStyles() {
  const stylesSrc = path.join(root, "styles");
  const stylesDst = path.join(outDir, "styles");
  fs.mkdirSync(stylesDst, { recursive: true });

  const usedTokens = collectUsedColorTokens(root);
  const stats = { sourceFiles: 0, sourceBytes: 0, outFiles: 0, outBytes: 0, prunedTokenDecls: 0, verifiedTokenDefs: 0 };
  const bundledCssByFile = {};

  for (const entryName of ["warhammer-dbc.css", "automation.css"]) {
    const srcPath = path.join(stylesSrc, entryName);
    if (!fs.existsSync(srcPath)) continue;
    const flattened = bundleCssEntry(srcPath, stylesSrc, usedTokens, stats);
    const minified = minifyCssSafe(flattened);

    // Self-check: no residual @import, balanced braces
    if (/@import\s+/i.test(minified)) {
      throw new Error(`CSS bundle ${entryName} still contains @import!`);
    }
    let open = 0, close = 0, q = "";
    for (let i = 0; i < minified.length; i++) {
      const c = minified[i];
      if (q) { if (c === "\\") i++; else if (c === q) q = ""; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (c === "{") open++; else if (c === "}") close++;
    }
    if (open !== close) {
      throw new Error(`CSS bundle ${entryName} has unbalanced braces: open=${open} close=${close}`);
    }

    bundledCssByFile[entryName] = minified;
    const dstPath = path.join(stylesDst, entryName);
    fs.writeFileSync(dstPath, minified, "utf8");
    stats.outFiles++;
    stats.outBytes += Buffer.byteLength(minified);
  }

  // Self-check: zero undefined --c-* / --cr-* custom properties in bundled CSS
  const tokenCheck = verifyBundledTokens(bundledCssByFile);
  stats.verifiedTokenDefs = tokenCheck.definedCount;
  if (tokenCheck.missing.length > 0) {
    const sample = tokenCheck.missing.slice(0, 15).map(x => `${x.file}:${x.token}`).join(", ");
    const extra = tokenCheck.missing.length > 15 ? `, +${tokenCheck.missing.length - 15} more` : "";
    throw new Error(
      `CSS bundle contains ${tokenCheck.missing.length} undefined --c-*/--cr-* token(s): ${sample}${extra}`
    );
  }

  return stats;
}

export function buildRelease() {
  if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  let copiedBytes = 0, copiedFiles = 0;
  for (const f of ALLOW_FILES) {
    const sp = path.join(root, f);
    if (!fs.existsSync(sp)) continue;
    fs.copyFileSync(sp, path.join(outDir, f));
    copiedBytes += fs.statSync(sp).size;
    copiedFiles++;
  }
  for (const d of ALLOW_DIRS) {
    const sp = path.join(root, d);
    if (!fs.existsSync(sp)) continue;
    const sub = copyDir(sp, path.join(outDir, d), { skipEphemeralPacks: d === "packs" });
    copiedBytes += sub.bytes;
    copiedFiles += sub.files;
  }

  // Self-check: verify every compendium pack declared in system.json is staged with valid LevelDB files
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));
  const declaredPacks = Array.isArray(manifest.packs) ? manifest.packs : [];
  const missingPacks = [];
  for (const p of declaredPacks) {
    const rel = String(p.path || "").replace(/^\.\//, "");
    const packDir = path.join(outDir, rel);
    if (!fs.existsSync(packDir)) {
      missingPacks.push(`${p.name} (dir missing)`);
      continue;
    }
    const files = fs.readdirSync(packDir);
    const hasCurrent = files.includes("CURRENT");
    const hasManifest = files.some(f => f.startsWith("MANIFEST-"));
    const hasData = files.some(f => f.endsWith(".ldb") || f.endsWith(".log"));
    if (!hasCurrent || !hasManifest || !hasData) {
      missingPacks.push(`${p.name} (incomplete LevelDB: ${files.join(", ")})`);
    }
  }
  if (missingPacks.length) {
    throw new Error(`Release packs self-check failed (${missingPacks.length}/${declaredPacks.length}): ${missingPacks.join("; ")}`);
  }

  const cssStats = buildOptimizedStyles();
  copiedBytes += cssStats.outBytes;
  copiedFiles += cssStats.outFiles;

  const skipped = [];
  for (const ent of fs.readdirSync(root, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    if (SKIP_DIRS.has(ent.name) && !ALLOW_DIRS.includes(ent.name)) {
      const st = dirSize(path.join(root, ent.name));
      if (st.files > 0) skipped.push({ name: ent.name, ...st });
    }
  }

  console.log(`Release staged at ${outDir}: ${copiedFiles} files (${(copiedBytes / (1024 * 1024)).toFixed(2)} MB).`);
  console.log(
    `CSS bundled & minified: ${cssStats.sourceFiles} files (${(cssStats.sourceBytes / 1024).toFixed(1)} KB)`
    + ` -> ${cssStats.outFiles} files (${(cssStats.outBytes / 1024).toFixed(1)} KB), pruned ${cssStats.prunedTokenDecls} unused token declarations`
    + ` (${cssStats.verifiedTokenDefs} live token defs verified, 0 undefined).`
  );
  if (skipped.length) {
    console.log("Excluded non-runtime directories:");
    for (const s of skipped) {
      console.log(`  - ${s.name}: ${s.files} files (${(s.bytes / (1024 * 1024)).toFixed(2)} MB)`);
    }
  }
  return { outDir, copiedFiles, copiedBytes, cssStats };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  buildRelease();
}
