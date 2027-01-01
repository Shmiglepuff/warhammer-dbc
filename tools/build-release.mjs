// tools/build-release.mjs
// Собирает чистый релизный каталог Foundry (dist/warhammer-dbc) без books/,
// _audit_backup/, tests/, .tmp/ и служебного мусора.
// Оптимизация под Radmin VPN и быстрое открытие окон:
//  • разворачивает все 98 @import из styles/warhammer-dbc.css в ОДИН файл (99 → 2 HTTP-запроса);
//  • вырезает неиспользуемые --c-*/--cr-* токены из tokens.css (меньше нагрузка на StyleResolver);
//  • безопасно минифицирует итоговый CSS без потери качества и с пересчётом всех url(...).
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const root = process.cwd();
const outDir = path.join(root, "dist", "warhammer-dbc");

const ALLOW_FILES = ["system.json", "warhammer-dbc.mjs", "critical-tables.mjs"];
const ALLOW_DIRS = ["module", "data", "templates", "lang", "packs", "assets"];
const STATIC_FILES_BUNDLED = ["system.json"];
const STATIC_DIRS_BUNDLED = ["data", "templates", "lang", "packs", "assets"];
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

/** Вторичные CSS-бандлы, лениво подгружаемые через module/helpers/lazy-css.mjs. */
export const LAZY_CSS_BUNDLES = {
  shx: ["cog/cog-ship.css"],
  sector: ["ui/systems-overview.css", "cog/cog-sector.css", "cog/cog-starsys.css", "sector-polish.css", "planet-studio.css", "cog/cog-sector-reliquary.css", "cog/cog-webway.css", "commorragh.css", "cog/cog-campaign.css"],
  ship: ["sheets/ship-sheet.css", "ui/ship-forge.css", "cog/cog-ship-reliquary.css"],
  craft: ["ui/craft-workshop.css", "cog/cog-craft.css", "cog/cog-craft-reliquary.css"],
  cogitator: ["ui/cogitator.css", "cog/cog-cogitator.css", "cog/cog-cogitator-reliquary.css"],
  hacking: ["ui/hack-minigames.css"],
  surgeon: ["ui/surgeon.css", "cog/cog-surgeon.css", "cog/cog-surgeon-reliquary.css"],
  relations: ["cog/cog-relations.css"],
  vehicle: ["sheets/vehicle-sheet.css", "cog/cog-vehicle.css"],
  veil: ["ui/tarot.css", "ui/veil.css", "ui/veil-defile.css", "cog/cog-veil.css"],
  "gm-console": ["ui/gm-console.css"],
  trade: ["cog/cog-trade.css"],
  bestiary: ["ui/bestiary.css"],
  "battle-hq": ["ui/battle-hq.css", "ui/command-console.css", "ui/rig-manager.css"],
  libraries: ["cog/cog-libraries.css"],
  chargen: ["cog/cog-chargen.css"],
  item: ["sheets/item-sheet.css", "cog/cog-item.css", "cog/cog-item-reliquary.css"],
  "actors-extra": ["sheets/daemon-sheet.css", "sheets/demon-prince-sheet.css", "sheets/horde-sheet.css", "cog/cog-daemon.css", "cog/cog-actors-reliquary.css"],
  "scene-nexus": ["ui/scene-nexus.css", "cog/cog-scene-nexus.css"],
  "ship-hud": ["cog/cog-ship-hud.css"],
  "vehicle-hud": ["cog/cog-vehicle-hud.css"],
  settings: ["ui/system-settings.css"],
  "action-wheel": ["ui/action-wheel.css"],
  "action-wheel-rt": ["cog/cog-action-wheel-reliquary.css"],
  "elite-dialogs": ["ui/elite-dialogs.css"],
  "chargen-rt": ["cog/cog-chargen-reliquary.css"],
  "veil-rt": ["cog/cog-veil-reliquary.css"],
  "bestiary-rt": ["cog/cog-bestiary-reliquary.css"],
  "battle-hq-rt": ["cog/cog-battle-hq-reliquary.css"],
  "actor-nav": ["sheets/actor-nav.css"],
  "actor-tech": ["sheets/actor-tech.css", "cog/cog-tech.css"],
  "actor-psy": ["cog/cog-psy.css"],
  "actor-faith": ["cog/cog-faith.css"],
  "actor-possession": ["sheets/possession.css"],
  "actor-haemonculus": ["sheets/haemonculus.css"],
  "actor-necron": ["sheets/necron-forge.css"],
  "actor-sheet-pre": [
    "sheets/actor-header.css", "sheets/actor-stats.css", "sheets/actor-combat.css",
    "sheets/actor-combat-cog.css", "sheets/actor-cog.css", "sheets/actor-stats-cog.css",
    "sheets/actor-advance-cog.css", "sheets/actor-decor.css", "sheets/actor-gear.css",
    "sheets/actor-advance.css", "sheets/actor-notes.css", "sheets/actor-effects.css",
    "sheets/actor-psy.css", "sheets/actor-body.css", "sheets/chaos-heretic.css",
    "cog/cog-character.css", "cog/cog-body.css", "cog/cog-bioscan.css",
    "cog/cog-combat.css", "cog/cog-advance.css", "cog/cog-stats.css",
    "cog/cog-abilities.css", "cog/cog-powers.css", "cog/cog-gear.css",
    "cog/cog-xenos.css", "cog/cog-chaos.css", "cog/cog-paths.css"
  ],
  "actor-sheet-rt": ["cog/cog-sheet-reliquary.css", "cog/cog-sheet-tabs-reliquary.css"],
  nightlords: ["nightlords.css"],
  downtime: ["ui/downtime-hub.css"],
  homebrew: ["ui/homebrew-studio.css"],
  "quick-ref": ["ui/quick-reference.css"],
  "squad-cohesion": ["ui/squad-cohesion.css"],
  "gm-swarm": ["ui/gm-swarm.css"],
  "combat-telemetry": ["ui/combat-telemetry.css"],
  "xp-advisor": ["ui/xp-advisor.css"],
  "body-paperdoll": ["ui/body-paperdoll.css"],
  "onboarding-tour": ["ui/onboarding-tour.css"],
  "warp-voyage": ["ui/warp-voyage.css"],
  "loot-acquisition": ["ui/loot-acquisition.css"],
  "party-auspex": ["ui/party-auspex.css"],
  "npc-forge": ["ui/npc-forge.css"],
  "quest-log": ["ui/quest-log.css"]
};

/** Недефолтные темы, выносимые из eager warhammer-dbc.css в lazy-theme-<id>.css. */
export const LAZY_THEME_IDS = Object.freeze(["chaos", "night", "aeldari", "drukhari", "haemonculi", "harlequin", "necron"]);

const LAZY_CSS_FILE_SET = new Set(Object.values(LAZY_CSS_BUNDLES).flat());

function copyDir(src, dst, { skipEphemeralPacks = false, skipMarkdown = true } = {}) {
  fs.mkdirSync(dst, { recursive: true });
  let bytes = 0, files = 0;
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const sp = path.join(src, ent.name);
    const dp = path.join(dst, ent.name);
    if (ent.isDirectory()) {
      const sub = copyDir(sp, dp, { skipEphemeralPacks, skipMarkdown });
      bytes += sub.bytes;
      files += sub.files;
    } else {
      if (skipEphemeralPacks && EPHEMERAL_PACK_FILES.has(ent.name)) continue;
      if (skipMarkdown && ent.name.toLowerCase().endsWith(".md")) continue;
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
    ...walkFiles(path.join(baseDir, "data"), ".json"),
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

/** Переписывает относительные url(...) из каталога исходника (relFromRoot) относительно целевого каталога (targetRelFromRoot). */
export function rewriteRelativeUrls(css, fromRelPosix, toRelPosix = "styles") {
  const fromNorm = fromRelPosix && fromRelPosix !== "." ? fromRelPosix : "";
  const toNorm = toRelPosix && toRelPosix !== "." ? toRelPosix : "";
  if (fromNorm === toNorm) return css;
  return css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (full, q, raw) => {
    const trimmed = raw.trim();
    if (!trimmed || /^(?:data:|https?:|\/\/|\/|#)/i.test(trimmed)) return full;
    const [urlPart, suffix = ""] = trimmed.split(/(?=[?#])/);
    const resolved = path.posix.normalize(path.posix.join(fromNorm, urlPart));
    const rewritten = path.posix.relative(toNorm, resolved);
    return `url(${q}${rewritten}${suffix}${q})`;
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
 * Проверяет, что глобальные токены Реликвария (--cs-*), используемые в core CSS
 * или независимых ленивых окнах (Нексус, Завеса, Настройки и т.д.), объявлены в
 * eager warhammer-dbc.css (а не спрятаны внутри lazy-actor-sheet-rt.css),
 * и что каждая не-дефолтная тема объявляет свой --cs-panel-url в lazy-theme-<id>.css.
 */
export function verifyGlobalReliquaryTokens(bundledCssByFile) {
  const coreCss = stripCssComments(String(bundledCssByFile["warhammer-dbc.css"] || ""));
  const coreDefined = new Set();
  for (const m of coreCss.matchAll(/(--cs-[a-z0-9-]+)\s*:/gi)) coreDefined.add(m[1]);

  const missingInCore = [];
  const seen = new Set();
  for (const [fileName, css] of Object.entries(bundledCssByFile)) {
    if (fileName.startsWith("lazy-theme-") || fileName.startsWith("lazy-actor-sheet-")) continue;
    const clean = stripCssComments(String(css || ""));
    for (const m of clean.matchAll(/var\(\s*(--cs-[a-z0-9-]+)(?:\s*,|\s*\))/gi)) {
      const tok = m[1];
      if (!coreDefined.has(tok)) {
        const key = `${fileName}:${tok}`;
        if (!seen.has(key)) {
          seen.add(key);
          missingInCore.push({ file: fileName, token: tok });
        }
      }
    }
  }

  const missingThemeFrames = [];
  for (const themeId of LAZY_THEME_IDS) {
    const key = `lazy-theme-${themeId}.css`;
    const themeCss = stripCssComments(String(bundledCssByFile[key] || ""));
    if (!/--cs-panel-url\s*:/i.test(themeCss)) missingThemeFrames.push(key);
  }
  return { coreDefinedCount: coreDefined.size, missingInCore, missingThemeFrames };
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
 * комментарии и лишние пробелы вокруг { } ; , > ~ ( ), после :, перед !important,
 * сокращает 6-значные hex (#rrggbb -> #rgb) и безопасные :0px / ,0px -> 0.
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
      if (inSpace && parts.length && !"{};(,:>~".includes(lastCh)) pushCh(" ");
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

    if (ch === "{" || ch === "}" || ch === ";" || ch === ")" || ch === "," || ch === ">" || ch === "~") {
      if (ch === "}" && lastCh === ";") parts.pop();
      inSpace = false;
      pushCh(ch);
      i++;
      continue;
    }

    if (ch === "!" && css.slice(i, i + 10).toLowerCase() === "!important") {
      inSpace = false;
      pushCh("!");
      i++;
      continue;
    }

    if (inSpace && parts.length && !"{};(,:>~".includes(lastCh)) {
      pushCh(" ");
    }
    inSpace = false;
    pushCh(ch);
    i++;
  }
  const joined = parts.join("").trim();
  // Safe token-level shrink outside quoted strings & custom properties: #rrggbb -> #rgb and (:|,)0px -> $10
  return joined.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|--[a-zA-Z0-9_-]+:0px(?=[;,)} ]))|#([0-9a-fA-F])\2([0-9a-fA-F])\3([0-9a-fA-F])\4(?![0-9a-fA-F])|([:,])0px(?=[;,)} ])/g,
    (m, keep, r, g, b, sep) => {
      if (keep) return keep;
      if (r) return `#${r}${g}${b}`.toLowerCase();
      return `${sep}0`;
    }
  );
}

/** Рекурсивно склеивает @import внутри entryCss относительно targetRelPosix. */
export function bundleCssEntry(entryFile, stylesDir, usedTokens, stats, visited = new Set(), { skipRelSet = null, targetRelPosix = "styles", coreTokens = null } = {}) {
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
    const res = coreTokens ? pruneTokensSplit(raw, coreTokens, usedTokens) : pruneUnusedTokens(raw, usedTokens);
    raw = res.css;
    stats.prunedTokenDecls += res.pruned;
  }

  const fileDir = path.dirname(full);
  const fromRelPosix = path.relative(root, fileDir).split(path.sep).join("/");

  const importRe = /@import\s+(?:url\(\s*(['"]?)([^)'"]+)\1\s*\)|(['"])([^'"]+)\3)\s*;/g;
  let result = "";
  let lastIdx = 0;
  let m;
  while ((m = importRe.exec(raw))) {
    const chunk = raw.slice(lastIdx, m.index);
    if (chunk) result += rewriteRelativeUrls(chunk, fromRelPosix, targetRelPosix);
    const targetRel = m[2] || m[4];
    const targetFull = path.resolve(fileDir, targetRel);
    if (!fs.existsSync(targetFull)) {
      throw new Error(`Missing CSS @import target: ${targetRel} (from ${path.relative(root, full)})`);
    }
    const relFromStyles = path.relative(stylesDir, targetFull).split(path.sep).join("/");
    if (!skipRelSet || !skipRelSet.has(relFromStyles)) {
      result += "\n" + bundleCssEntry(targetFull, stylesDir, usedTokens, stats, visited, { skipRelSet, targetRelPosix, coreTokens }) + "\n";
    }
    lastIdx = importRe.lastIndex;
  }
  const tail = raw.slice(lastIdx);
  if (tail) result += rewriteRelativeUrls(tail, fromRelPosix, targetRelPosix);
  return result;
}

function assertCleanCssBundle(entryName, minified) {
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
}

/** Разбивает верхний уровень минифицированного CSS на отдельные правила с учётом строк и вложенных {}. */
export function splitTopLevelCss(css) {
  const out = [];
  let i = 0;
  const n = css.length;
  let start = 0;
  let depth = 0;
  let q = "";
  while (i < n) {
    const c = css[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === q) q = "";
      i++;
      continue;
    }
    if (c === '"' || c === "'") { q = c; i++; continue; }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        const s = css.slice(start, i + 1).trim();
        if (s) out.push(s);
        start = i + 1;
      }
    } else if (c === ";" && depth === 0) {
      const s = css.slice(start, i + 1).trim();
      if (s) out.push(s);
      start = i + 1;
    }
    i++;
  }
  if (start < n) {
    const tail = css.slice(start).trim();
    if (tail) out.push(tail);
  }
  return out;
}

const SINGLE_THEME_PREFIX_RE = /^html\.wh-theme-(chaos|night|aeldari|drukhari|haemonculi|harlequin|necron)(?:[.\s:>+~[]|$)/;

/** Если ВСЕ селекторы верхнеуровневого CSS-правила принадлежат строго одной не-дефолтной теме — вернуть её ID. */
export function detectSingleThemeRule(stmt) {
  if (!stmt || stmt.startsWith("@")) return null;
  const brace = stmt.indexOf("{");
  if (brace < 0) return null;
  const sel = stmt.slice(0, brace).trim();
  const parts = [];
  let p = 0, b = 0, cur = "";
  for (let i = 0; i < sel.length; i++) {
    const c = sel[i];
    if (c === "(") p++;
    else if (c === ")") p--;
    else if (c === "[") b++;
    else if (c === "]") b--;
    else if (c === "," && p === 0 && b === 0) {
      parts.push(cur.trim());
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  if (!parts.length) return null;
  let found = null;
  for (const part of parts) {
    const m = SINGLE_THEME_PREFIX_RE.exec(part);
    if (!m) return null;
    if (found && found !== m[1]) return null;
    found = m[1];
  }
  return found;
}

/** Извлекает :root-объявления --c- и --cr- из styles/themes/tokens.css в Map<token, value>. */
function parseRootTokenMap(baseDir = root) {
  const map = new Map();
  const tokensPath = path.join(baseDir, "styles", "themes", "tokens.css");
  if (!fs.existsSync(tokensPath)) return map;
  const src = stripCssComments(fs.readFileSync(tokensPath, "utf8"));
  const m = /:root\s*\{([^}]*)\}/.exec(src);
  if (!m) return map;
  for (const d of m[1].matchAll(TOKEN_DECL_RE)) {
    map.set(d[1], d[2].trim());
  }
  return map;
}

/** Замыкание множества токенов по зависимостям внутри tokens.css (правые части var(--c-*)). */
function expandTokenClosure(seedSet, tokensDeps) {
  const out = new Set(seedSet);
  const queue = [...out];
  while (queue.length) {
    const cur = queue.pop();
    const children = tokensDeps.get(cur);
    if (!children) continue;
    for (const ch of children) {
      if (!out.has(ch)) {
        out.add(ch);
        queue.push(ch);
      }
    }
  }
  return out;
}

function buildTokensDepsMap(baseDir = root) {
  const deps = new Map();
  const tokensPath = path.join(baseDir, "styles", "themes", "tokens.css");
  if (!fs.existsSync(tokensPath)) return deps;
  const tokensSrc = stripCssComments(fs.readFileSync(tokensPath, "utf8"));
  for (const m of tokensSrc.matchAll(TOKEN_DECL_RE)) {
    const name = m[1];
    const rhs = m[2];
    for (const r of rhs.matchAll(TOKEN_RE)) {
      if (r[0] === name) continue;
      if (!deps.has(name)) deps.set(name, new Set());
      deps.get(name).add(r[0]);
    }
  }
  return deps;
}

/** Разделяет токены на нужные eager-ядру (core) и нужные только ленивым бандлам. */
function collectCoreUsedTokens(baseDir = root, tokensDeps = new Map()) {
  const used = new Set();
  const stylesDir = path.join(baseDir, "styles");
  const tokensAbs = path.resolve(stylesDir, "themes", "tokens.css");
  const lazyAbsSet = new Set([...LAZY_CSS_FILE_SET].map(rel => path.resolve(stylesDir, ...rel.split("/"))));
  const rootMjs = ALLOW_FILES
    .filter(f => f.endsWith(".mjs"))
    .map(f => path.join(baseDir, f))
    .filter(f => fs.existsSync(f));
  const scanFiles = [
    ...walkFiles(stylesDir, ".css").filter(f => {
      const abs = path.resolve(f);
      return abs !== tokensAbs && !lazyAbsSet.has(abs);
    }),
    ...walkFiles(path.join(baseDir, "templates"), ".hbs"),
    ...walkFiles(path.join(baseDir, "module"), ".mjs"),
    ...rootMjs
  ];
  for (const f of scanFiles) {
    const raw = fs.readFileSync(f, "utf8");
    const src = f.endsWith(".css") ? stripCssComments(raw) : raw;
    for (const m of src.matchAll(TOKEN_RE)) used.add(m[0]);
  }
  return expandTokenClosure(used, tokensDeps);
}

/**
 * Удаляет из :root блока tokens.css токены, не нужные core CSS (уменьшает размер
 * StyleInheritedVariables на html), при этом сохраняя тематические переопределения
 * для всех реально используемых в проекте токенов (они уедут в lazy-theme-<id>.css).
 */
function pruneTokensSplit(css, coreTokens, allUsedTokens) {
  let pruned = 0;
  let isFirstRoot = true;
  const out = css.replace(/([^{}]+)\{([^{}]*)\}/g, (full, sel, body) => {
    const isRoot = sel.trim() === ":root" && isFirstRoot;
    if (isRoot) isFirstRoot = false;
    const allow = isRoot ? coreTokens : allUsedTokens;
    const nextBody = body.replace(/^\s*(--(?:c|cr)-[a-z0-9-]+)\s*:[^;]+;\s*$/gm, (line, name) => {
      if (allow.has(name)) return line;
      pruned++;
      return "";
    });
    return `${sel}{${nextBody}}`;
  });
  return { css: out, pruned };
}

export function buildOptimizedStyles(targetOutDir = outDir) {
  const stylesSrc = path.join(root, "styles");
  const stylesDst = path.join(targetOutDir, "styles");
  fs.mkdirSync(stylesDst, { recursive: true });

  const tokensDeps = buildTokensDepsMap(root);
  const allUsedTokens = collectUsedColorTokens(root);
  const coreUsedTokens = collectCoreUsedTokens(root, tokensDeps);
  const rootTokenMap = parseRootTokenMap(root);
  const stats = {
    sourceFiles: 0,
    sourceBytes: 0,
    outFiles: 0,
    outBytes: 0,
    coreOutBytes: 0,
    lazyOutFiles: 0,
    lazyOutBytes: 0,
    themeOutFiles: 0,
    themeOutBytes: 0,
    prunedTokenDecls: 0,
    verifiedTokenDefs: 0
  };
  const bundledCssByFile = {};

  for (const entryName of ["warhammer-dbc.css", "automation.css"]) {
    const srcPath = path.join(stylesSrc, entryName);
    if (!fs.existsSync(srcPath)) continue;
    const isMain = entryName === "warhammer-dbc.css";
    const flattened = bundleCssEntry(srcPath, stylesSrc, allUsedTokens, stats, new Set(), {
      skipRelSet: isMain ? LAZY_CSS_FILE_SET : null,
      targetRelPosix: "styles",
      coreTokens: isMain ? coreUsedTokens : null
    });
    const rawMin = minifyCssSafe(flattened);

    if (isMain) {
      // Выносим чисто однотемные правила (html.wh-theme-<id>...) и их tokens.css-блоки в lazy-theme-<id>.css
      const themeBuckets = Object.fromEntries(LAZY_THEME_IDS.map(t => [t, []]));
      const coreStmts = [];
      for (const stmt of splitTopLevelCss(rawMin)) {
        const th = detectSingleThemeRule(stmt);
        if (th && themeBuckets[th]) themeBuckets[th].push(stmt);
        else coreStmts.push(stmt);
      }
      const coreMin = ":root{--wh-lazy-css:1}" + coreStmts.join("");
      assertCleanCssBundle(entryName, coreMin);
      bundledCssByFile[entryName] = coreMin;
      fs.writeFileSync(path.join(stylesDst, entryName), coreMin, "utf8");
      const coreSz = Buffer.byteLength(coreMin);
      stats.outFiles++;
      stats.outBytes += coreSz;
      stats.coreOutBytes += coreSz;

      for (const themeId of LAZY_THEME_IDS) {
        const themeCss = themeBuckets[themeId].join("");
        const outKey = `lazy-theme-${themeId}.css`;
        assertCleanCssBundle(outKey, themeCss);
        bundledCssByFile[outKey] = themeCss;
        fs.writeFileSync(path.join(stylesDst, outKey), themeCss, "utf8");
        const tSz = Buffer.byteLength(themeCss);
        stats.outFiles++;
        stats.outBytes += tSz;
        stats.lazyOutFiles++;
        stats.lazyOutBytes += tSz;
        stats.themeOutFiles++;
        stats.themeOutBytes += tSz;
      }
    } else {
      assertCleanCssBundle(entryName, rawMin);
      bundledCssByFile[entryName] = rawMin;
      fs.writeFileSync(path.join(stylesDst, entryName), rawMin, "utf8");
      const sz = Buffer.byteLength(rawMin);
      stats.outFiles++;
      stats.outBytes += sz;
      stats.coreOutBytes += sz;
    }
  }

  for (const [bundleName, relList] of Object.entries(LAZY_CSS_BUNDLES)) {
    const visited = new Set();
    let flattened = "";
    for (const rel of relList) {
      const srcPath = path.join(stylesSrc, ...rel.split("/"));
      if (!fs.existsSync(srcPath)) {
        throw new Error(`Missing lazy CSS source: styles/${rel} (bundle "${bundleName}")`);
      }
      flattened += "\n" + bundleCssEntry(srcPath, stylesSrc, allUsedTokens, stats, visited, {
        targetRelPosix: "styles"
      }) + "\n";
    }
    let minified = minifyCssSafe(flattened);
    // Дописываем в начало ленивого бандла только те :root-токены, которых нет в eager core :root.
    const lazyNeeded = new Set();
    for (const m of minified.matchAll(TOKEN_VAR_RE)) {
      if (!coreUsedTokens.has(m[1])) lazyNeeded.add(m[1]);
    }
    if (lazyNeeded.size) {
      const extraTokens = expandTokenClosure(lazyNeeded, tokensDeps);
      const decls = [];
      for (const tok of extraTokens) {
        if (coreUsedTokens.has(tok)) continue;
        const val = rootTokenMap.get(tok);
        if (val !== undefined) decls.push(`${tok}:${val}`);
      }
      if (decls.length) minified = `:root{${decls.join(";")}}` + minified;
    }
    const outKey = `lazy-${bundleName}.css`;
    assertCleanCssBundle(outKey, minified);
    bundledCssByFile[outKey] = minified;
    fs.writeFileSync(path.join(stylesDst, outKey), minified, "utf8");
    const sz = Buffer.byteLength(minified);
    stats.outFiles++;
    stats.outBytes += sz;
    stats.lazyOutFiles++;
    stats.lazyOutBytes += sz;
  }

  // Self-check: zero undefined --c-* / --cr-* custom properties across core + lazy CSS
  const tokenCheck = verifyBundledTokens(bundledCssByFile);
  stats.verifiedTokenDefs = tokenCheck.definedCount;
  if (tokenCheck.missing.length > 0) {
    const sample = tokenCheck.missing.slice(0, 15).map(x => `${x.file}:${x.token}`).join(", ");
    const extra = tokenCheck.missing.length > 15 ? `, +${tokenCheck.missing.length - 15} more` : "";
    throw new Error(
      `CSS bundle contains ${tokenCheck.missing.length} undefined --c-*/--cr-* token(s): ${sample}${extra}`
    );
  }

  // Self-check: all global --cs-* Reliquary tokens used outside actor sheets live in eager core + per-theme frames
  const relCheck = verifyGlobalReliquaryTokens(bundledCssByFile);
  if (relCheck.missingInCore.length > 0) {
    const sample = relCheck.missingInCore.slice(0, 15).map(x => `${x.file}:${x.token}`).join(", ");
    const extra = relCheck.missingInCore.length > 15 ? `, +${relCheck.missingInCore.length - 15} more` : "";
    throw new Error(
      `Global Reliquary --cs-* token(s) missing from eager core CSS: ${sample}${extra}`
    );
  }
  if (relCheck.missingThemeFrames.length > 0) {
    throw new Error(
      `Theme bundle(s) missing --cs-panel-url frame token: ${relCheck.missingThemeFrames.join(", ")}`
    );
  }

  return stats;
}

function computeSeedContentHash(baseDir = root) {
  const hash = crypto.createHash("sha256");
  const targets = [
    ...walkFiles(path.join(baseDir, "module", "seed"), ".mjs"),
    ...walkFiles(path.join(baseDir, "module", "constants"), ".mjs"),
    ...walkFiles(path.join(baseDir, "module", "loyalists"), ".mjs"),
    ...walkFiles(path.join(baseDir, "module", "nightlords"), ".mjs"),
    ...walkFiles(path.join(baseDir, "data"), ".json")
  ].sort();
  for (const f of targets) {
    hash.update(path.relative(baseDir, f).replace(/\\/g, "/"));
    hash.update("\0");
    hash.update(fs.readFileSync(f));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 16);
}

function tryLoadEsbuild() {
  try {
    return require("esbuild");
  } catch {
    return null;
  }
}

/**
 * Переписывает ведущие статические `import`-директивы ленивого esbuild-чанка,
 * склеивая все ссылки на объединённые eager-чанки в один `import` из `coreRelSpec`.
 */
export function rewriteLazyChunkImports(code, chunkAliasMap, coreRelSpec) {
  const n = code.length;
  let pos = 0;
  const keptImports = [];
  const coreSpecs = [];
  let touchedEager = false;

  const skipWs = () => {
    while (pos < n && /\s/.test(code[pos])) pos++;
  };

  while (pos < n) {
    skipWs();
    if (!code.startsWith("import", pos)) break;
    const afterKw = code[pos + 6];
    // Отличаем статический `import...` от динамического `import(...)` и `import.meta`.
    if (afterKw === "(" || afterKw === "." || (afterKw && /[A-Za-z0-9_$]/.test(afterKw))) break;

    const stmtStart = pos;
    pos += 6;
    skipWs();

    let clause = "";
    if (code[pos] === '"' || code[pos] === "'") {
      // Side-effect import: import"./chunk.mjs";
    } else if (code[pos] === "{") {
      const closeBrace = code.indexOf("}", pos);
      if (closeBrace < 0) throw new Error("Unclosed named import in lazy chunk");
      clause = code.slice(pos + 1, closeBrace);
      pos = closeBrace + 1;
      skipWs();
      if (!code.startsWith("from", pos)) throw new Error("Expected 'from' after named import");
      pos += 4;
      skipWs();
    } else {
      // Иной вид статического импорта (default / namespace): оставляем как есть, но проверяем цель.
      const semi = code.indexOf(";", pos);
      if (semi < 0) throw new Error("Unterminated import statement in lazy chunk");
      const rawStmt = code.slice(stmtStart, semi + 1);
      const specM = rawStmt.match(/["']([^"']+)["']/);
      const base = specM ? path.basename(specM[1]) : "";
      if (chunkAliasMap.has(base)) {
        throw new Error(`Unsupported non-named import from consolidated eager chunk: ${rawStmt}`);
      }
      keptImports.push(rawStmt);
      pos = semi + 1;
      continue;
    }

    const q = code[pos];
    if (q !== '"' && q !== "'") throw new Error(`Expected quote in import specifier at ${pos}`);
    const endQ = code.indexOf(q, pos + 1);
    if (endQ < 0) throw new Error("Unterminated string literal in import statement");
    const spec = code.slice(pos + 1, endQ);
    pos = endQ + 1;
    skipWs();
    if (code[pos] === ";") pos++;
    const rawStmt = code.slice(stmtStart, pos);

    const base = path.basename(spec);
    const eagerEntry = chunkAliasMap.get(base);
    if (!eagerEntry) {
      keptImports.push(rawStmt);
      continue;
    }

    touchedEager = true;
    if (clause.trim()) {
      for (const part of clause.split(",")) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        const asMatch = trimmed.match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
        const expName = asMatch ? asMatch[1] : trimmed;
        const localName = asMatch ? asMatch[2] : trimmed;
        const alias = eagerEntry.exportMap.get(expName);
        if (!alias) {
          throw new Error(`Missing export '${expName}' in consolidated eager chunk '${base}'`);
        }
        coreSpecs.push(alias === localName ? alias : `${alias} as ${localName}`);
      }
    }
  }

  const head = [];
  if (coreSpecs.length > 0) {
    head.push(`import{${coreSpecs.join(",")}}from"${coreRelSpec}";`);
  } else if (touchedEager) {
    head.push(`import"${coreRelSpec}";`);
  }
  if (keptImports.length > 0) head.push(keptImports.join(""));
  return head.join("") + code.slice(pos);
}

function buildBundledJs() {
  const esbuild = tryLoadEsbuild();
  if (!esbuild) return null;

  const seedHash = computeSeedContentHash(root);
  const srcFiles = [
    path.join(root, "warhammer-dbc.mjs"),
    path.join(root, "critical-tables.mjs"),
    ...walkFiles(path.join(root, "module"), ".mjs")
  ].filter(f => fs.existsSync(f));
  const sourceBytes = srcFiles.reduce((s, f) => s + fs.statSync(f).size, 0);

  const stageDir = path.join(outDir, "_js_stage");
  fs.mkdirSync(stageDir, { recursive: true });

  const result = esbuild.buildSync({
    entryPoints: [path.join(root, "warhammer-dbc.mjs")],
    outdir: stageDir,
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
    charset: "utf8",
    minify: true,
    keepNames: true,
    legalComments: "none",
    outExtension: { ".js": ".mjs" },
    entryNames: "[name]",
    chunkNames: "chunks/[name]-[hash]",
    define: {
      __WH_BUNDLED__: "true",
      __WH_SEED_HASH__: JSON.stringify(seedHash)
    },
    metafile: true,
    logLevel: "warning"
  });

  const outputs = Object.entries(result.metafile?.outputs || {})
    .filter(([rel]) => rel.endsWith(".mjs"));
  const entryOutKey = outputs.find(([rel]) => path.basename(rel) === "warhammer-dbc.mjs")?.[0];
  const eagerSet = new Set();
  if (entryOutKey) {
    const queue = [entryOutKey];
    while (queue.length) {
      const cur = queue.pop();
      if (eagerSet.has(cur)) continue;
      eagerSet.add(cur);
      const meta = result.metafile.outputs[cur];
      if (!meta) continue;
      for (const imp of meta.imports || []) {
        if (imp.kind === "import-statement" && result.metafile.outputs[imp.path]) {
          queue.push(imp.path);
        }
      }
    }
  }

  // Pass 2: консолидируем все ~138 статических eager-чанков в ОДИН chunks/core-<hash>.mjs,
  // чтобы холодный старт (особенно по HTTP/1.1 и Radmin VPN) делал 2 запроса вместо ~138.
  const lazyKeys = outputs.map(([rel]) => rel).filter(rel => !eagerSet.has(rel));
  const lazyAbsSet = new Set(lazyKeys.map(rel => path.resolve(root, rel)));
  const eagerChunkKeys = [...eagerSet]
    .filter(rel => rel !== entryOutKey)
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));

  // Проверяем, что ни один ленивый чанк не импортирует eager-чанк динамически.
  for (const rel of lazyKeys) {
    const meta = result.metafile.outputs[rel];
    for (const imp of meta?.imports || []) {
      if (imp.kind === "dynamic-import" && eagerSet.has(imp.path)) {
        throw new Error(`Cannot consolidate eager chunk dynamically imported by ${rel}: ${imp.path}`);
      }
    }
  }

  // Переносим warhammer-dbc.mjs в stageDir/chunks/, чтобы ВСЕ eager-файлы и _core-entry.mjs
  // находились в одном каталоге с ленивыми чанками (тогда external: ["./<lazy>.mjs"] работает
  // синхронно в esbuild.buildSync без плагинов и сохраняет точные пути для chunks/core-<hash>.mjs).
  const stageChunksDir = path.join(stageDir, "chunks");
  fs.mkdirSync(stageChunksDir, { recursive: true });
  const stageEntrySrc = fs.readFileSync(path.join(stageDir, "warhammer-dbc.mjs"), "utf8");
  const allChunkBases = new Set(
    outputs.filter(([rel]) => rel !== entryOutKey).map(([rel]) => path.basename(rel))
  );
  const relocatedEntrySrc = stageEntrySrc.replace(/(["'])\.\/chunks\/([^"']+\.mjs)\1/g, (m, q, base) =>
    allChunkBases.has(base) ? `${q}./${base}${q}` : m
  );
  fs.writeFileSync(path.join(stageChunksDir, "_entry-root.mjs"), relocatedEntrySrc, "utf8");

  const chunkAliasMap = new Map();
  const reexportLines = ['import "./_entry-root.mjs";'];
  const expectedAliases = new Set();
  eagerChunkKeys.forEach((rel, idx) => {
    const base = path.basename(rel);
    const exportsList = result.metafile.outputs[rel]?.exports || [];
    const exportMap = new Map();
    const specs = [];
    for (const expName of exportsList) {
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(expName) || expName === "default") {
        throw new Error(`Unsupported export '${expName}' in eager chunk ${base}`);
      }
      const alias = `e${idx}_${expName}`;
      exportMap.set(expName, alias);
      expectedAliases.add(alias);
      specs.push(`${expName} as ${alias}`);
    }
    chunkAliasMap.set(base, { idx, exportMap });
    if (specs.length > 0) {
      reexportLines.push(`export { ${specs.join(", ")} } from "./${base}";`);
    }
  });

  const coreEntryAbs = path.join(stageChunksDir, "_core-entry.mjs");
  fs.writeFileSync(coreEntryAbs, reexportLines.join("\n") + "\n", "utf8");

  const lazyExternalSpecs = lazyKeys.map(rel => `./${path.basename(rel)}`);
  const pass2 = esbuild.buildSync({
    entryPoints: [coreEntryAbs],
    bundle: true,
    splitting: false,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
    charset: "utf8",
    minify: true,
    keepNames: true,
    legalComments: "none",
    write: false,
    metafile: true,
    external: lazyExternalSpecs,
    logLevel: "warning"
  });

  const coreCode = pass2.outputFiles[0].text;
  const coreHash = crypto.createHash("sha256").update(coreCode).digest("hex").slice(0, 8).toUpperCase();
  const coreFileName = `core-${coreHash}.mjs`;
  const coreOutRel = `chunks/${coreFileName}`;
  const chunksOutDir = path.join(outDir, "chunks");
  fs.mkdirSync(chunksOutDir, { recursive: true });

  const coreOutAbs = path.join(chunksOutDir, coreFileName);
  fs.writeFileSync(coreOutAbs, coreCode, "utf8");
  const entryStub = `import"./${coreOutRel}";\n`;
  const entryAbs = path.join(outDir, "warhammer-dbc.mjs");
  fs.writeFileSync(entryAbs, entryStub, "utf8");

  // Сверяем экспорты итогового core-<hash>.mjs с картой алиасов.
  const pass2OutMeta = Object.values(pass2.metafile?.outputs || {})[0];
  const coreExportSet = new Set(pass2OutMeta?.exports || []);
  for (const alias of expectedAliases) {
    if (!coreExportSet.has(alias)) {
      throw new Error(`Consolidated core bundle missing expected export '${alias}'`);
    }
  }

  // Переписываем все ленивые чанки на единый ./core-<hash>.mjs и проверяем валидность синтаксиса.
  const coreRelSpec = `./${coreFileName}`;
  const eagerBaseRe = eagerChunkKeys.length
    ? new RegExp(eagerChunkKeys.map(k => path.basename(k).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"))
    : null;
  for (const rel of lazyKeys) {
    const srcAbs = path.resolve(root, rel);
    const base = path.basename(rel);
    const raw = fs.readFileSync(srcAbs, "utf8");
    const rewritten = rewriteLazyChunkImports(raw, chunkAliasMap, coreRelSpec);
    if (eagerBaseRe && eagerBaseRe.test(rewritten)) {
      throw new Error(`Lazy chunk ${base} still references a consolidated eager chunk`);
    }
    // Быстрая AST-проверка валидности JS переписанного ленивого чанка.
    esbuild.transformSync(rewritten, { loader: "js", target: "es2022" });
    fs.writeFileSync(path.join(chunksOutDir, base), rewritten, "utf8");
  }

  fs.rmSync(stageDir, { recursive: true, force: true });

  // Self-check: verify entry + core + every emitted chunk exists and has zero broken relative imports
  if (!fs.existsSync(entryAbs)) {
    throw new Error("JS bundle self-check failed: dist/warhammer-dbc/warhammer-dbc.mjs missing");
  }
  const emittedFiles = [entryAbs, ...walkFiles(chunksOutDir, ".mjs")];
  const relImpRe = /(?<![A-Za-z0-9_$"'])(?:from\s*["'](\.\.?\/[^"']+)["']|import\s*\(\s*["'](\.\.?\/[^"']+)["']\s*\)|import\s*["'](\.\.?\/[^"']+)["'])/g;
  let outBytes = 0;
  for (const f of emittedFiles) {
    const code = fs.readFileSync(f, "utf8");
    outBytes += Buffer.byteLength(code, "utf8");
    const dir = path.dirname(f);
    for (const m of code.matchAll(relImpRe)) {
      const spec = m[1] || m[2] || m[3];
      const target = path.resolve(dir, spec);
      if (!fs.existsSync(target)) {
        throw new Error(`JS bundle broken import: ${path.relative(outDir, f)} -> ${spec}`);
      }
    }
  }

  const entryBytes = Buffer.byteLength(entryStub, "utf8");
  const coreBytes = Buffer.byteLength(coreCode, "utf8");

  return {
    bundled: true,
    seedHash,
    sourceFiles: srcFiles.length,
    sourceBytes,
    outFiles: emittedFiles.length,
    outBytes,
    entryBytes,
    eagerCount: 2,
    eagerBytes: entryBytes + coreBytes,
    consolidatedFrom: eagerSet.size,
    coreFile: coreOutRel
  };
}

export function buildRelease() {
  if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const jsStats = buildBundledJs();
  const filesToCopy = jsStats ? STATIC_FILES_BUNDLED : ALLOW_FILES;
  const dirsToCopy = jsStats ? STATIC_DIRS_BUNDLED : ALLOW_DIRS;

  let copiedBytes = jsStats ? jsStats.outBytes : 0;
  let copiedFiles = jsStats ? jsStats.outFiles : 0;
  for (const f of filesToCopy) {
    const sp = path.join(root, f);
    if (!fs.existsSync(sp)) continue;
    fs.copyFileSync(sp, path.join(outDir, f));
    copiedBytes += fs.statSync(sp).size;
    copiedFiles++;
  }
  for (const d of dirsToCopy) {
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
  if (jsStats) {
    console.log(
      `JS bundled & code-split (esbuild): ${jsStats.sourceFiles} files (${(jsStats.sourceBytes / (1024 * 1024)).toFixed(2)} MB)`
      + ` -> ${jsStats.outFiles} files (${(jsStats.outBytes / (1024 * 1024)).toFixed(2)} MB);`
      + ` eager boot: ${jsStats.eagerCount} file(s) (${(jsStats.eagerBytes / 1024).toFixed(1)} KB, consolidated from ${jsStats.consolidatedFrom} chunks), seedHash=${jsStats.seedHash}.`
    );
  }
  console.log(
    `CSS bundled & minified: ${cssStats.sourceFiles} files (${(cssStats.sourceBytes / 1024).toFixed(1)} KB)`
    + ` -> core 2 files (${(cssStats.coreOutBytes / 1024).toFixed(1)} KB) + ${cssStats.lazyOutFiles} lazy chunks (${(cssStats.lazyOutBytes / 1024).toFixed(1)} KB),`
    + ` pruned ${cssStats.prunedTokenDecls} unused token decls (${cssStats.verifiedTokenDefs} live token defs verified, 0 undefined).`
  );
  if (skipped.length) {
    console.log("Excluded non-runtime directories:");
    for (const s of skipped) {
      console.log(`  - ${s.name}: ${s.files} files (${(s.bytes / (1024 * 1024)).toFixed(2)} MB)`);
    }
  }
  return { outDir, copiedFiles, copiedBytes, cssStats, jsStats };
}

const _real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
const isMain = Boolean(process.argv[1]) && _real(process.argv[1]) === _real(__filename);
if (isMain) {
  buildRelease();
}
