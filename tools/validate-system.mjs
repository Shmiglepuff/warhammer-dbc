#!/usr/bin/env node
// tools/validate-system.mjs
// ─────────────────────────────────────────────────────────────────────────────
// Strictly read-only quality, integrity, and Foundry v14 readiness auditor
// for the Warhammer DBC system (`warhammer-dbc/`).
//
// Zero external dependencies (Node.js ESM only).
// NEVER writes, modifies, or deletes any file in the target system directory.
//
// CLI usage:
//   node tools/validate-system.mjs [--target <path>] [--json] [--strict]
//
// Programmatic API:
//   import { auditSystem } from "../tools/validate-system.mjs";
//   const report = await auditSystem(targetDir);
// ─────────────────────────────────────────────────────────────────────────────

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_TARGET_DIR = path.resolve(__dirname, "..");

export const VALID_PACK_TYPES = new Set([
  "Actor",
  "Item",
  "JournalEntry",
  "Macro",
  "Playlist",
  "RollTable",
  "Scene",
  "Cards",
  "Adventure"
]);

export const ALLOWED_TALENT_MECH_KEYS = new Set([
  "test",
  "hit",
  "roll",
  "toggle",
  "aim",
  "reroll",
  "combatReroll",
  "psy",
  "fatigue",
  "onAdd",
  "dmgIn",
  "range"
]);

export const EXPECTED_BOOK_KEYS = Object.freeze([
  "core",
  "throne",
  "noctis",
  "void",
  "aeldari",
  "aeldari-branches",
  "aeldari-tech",
  "toad",
  "machines",
  "mechanicum",
  "deathcult",
  "necrons",
  "houserules"
]);

export const DEFAULT_TRAIT_ONLY_ELITES = Object.freeze([
  "Гемункул",
  "Бичеватель"
]);

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "graphify-out"]);

const REGEX_PRECEDING_KEYWORDS = new Set([
  "return", "case", "throw", "in", "of", "typeof", "void", "delete", "new", "else", "do", "yield", "await"
]);

const REGEX_PRECEDING_PUNCT = new Set([
  "(", "[", "{", ",", ";", ":", "=", "!", "&", "|", "?", "~", "+", "-", "*", "%", "^", "<", ">", "\n"
]);

/**
 * Parse CLI arguments (`--target <path>`, `--target=<path>`, `--json`, `--strict`, `--help`).
 * @param {string[]} argv
 */
export function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {
    target: DEFAULT_TARGET_DIR,
    json: false,
    strict: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--strict") {
      opts.strict = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--target") {
      if (i + 1 < argv.length) opts.target = path.resolve(argv[++i]);
    } else if (arg.startsWith("--target=")) {
      opts.target = path.resolve(arg.slice("--target=".length));
    }
  }
  return opts;
}

/**
 * Normalize path separators to POSIX forward slashes for cross-platform reports.
 */
function toPosix(rel) {
  return String(rel || "").replace(/\\/g, "/");
}

/**
 * Compute 1-based line number for a character offset in source text.
 */
function lineAtOffset(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) {
    if (src.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * Strip JS line comments (`//`) and block comments (`/* ... *\/`) while preserving
 * line numbers and respecting string literals, template literals, and regex literals.
 * Optionally masks template literal contents (`maskTemplates = true`) so code snippets
 * inside HTML/text templates never trigger false import matches.
 *
 * @param {string} src
 * @param {{ maskTemplates?: boolean }} [opts]
 * @returns {string}
 */
export function stripComments(src, { maskTemplates = false } = {}) {
  const out = [];
  const len = src.length;
  let i = 0;
  let prevTokenType = "punct"; // "punct" | "keyword" | "value"
  let prevChar = "";
  const templateBraceStack = []; // each entry tracks open `{` depth inside an active `${...}`

  const canStartRegex = () => prevTokenType === "punct" || prevTokenType === "keyword";
  const isMasking = () => maskTemplates && templateBraceStack.length > 0;
  const emit = (s) => {
    out.push(isMasking() ? s.replace(/[^\r\n]/g, " ") : s);
  };
  const emitChar = (c) => {
    out.push(isMasking() && c !== "\n" && c !== "\r" ? " " : c);
  };

  const consumeTemplateChunk = () => {
    while (i < len) {
      const c = src[i];
      const n = i + 1 < len ? src[i + 1] : "";
      if (c === "\\") {
        out.push(maskTemplates ? " " : c);
        i++;
        if (i < len) {
          const escChar = src[i];
          out.push(escChar === "\n" || escChar === "\r" ? escChar : (maskTemplates ? " " : escChar));
          i++;
        }
        continue;
      }
      if (c === "$" && n === "{") {
        out.push(maskTemplates ? "  " : "${");
        i += 2;
        templateBraceStack.push(1);
        prevTokenType = "punct";
        prevChar = "{";
        return; // resume main JS lexer inside `${...}`
      }
      if (c === "`") {
        out.push(maskTemplates ? " " : c);
        i++;
        prevTokenType = "value";
        prevChar = "`";
        return; // closed current template literal
      }
      out.push(c === "\n" || c === "\r" ? c : (maskTemplates ? " " : c));
      i++;
    }
  };

  while (i < len) {
    const ch = src[i];
    const next = i + 1 < len ? src[i + 1] : "";

    // Line comment
    if (ch === "/" && next === "/") {
      out.push("  ");
      i += 2;
      while (i < len && src[i] !== "\n") {
        out.push(src[i] === "\r" ? "\r" : " ");
        i++;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      out.push("  ");
      i += 2;
      while (i < len) {
        if (src[i] === "*" && i + 1 < len && src[i + 1] === "/") {
          out.push("  ");
          i += 2;
          break;
        }
        out.push(src[i] === "\n" || src[i] === "\r" ? src[i] : " ");
        i++;
      }
      continue;
    }

    // Regex literal
    if (ch === "/" && canStartRegex()) {
      emitChar(ch);
      i++;
      let inClass = false;
      while (i < len) {
        const c = src[i];
        emitChar(c);
        i++;
        if (c === "\\") {
          if (i < len) {
            emitChar(src[i]);
            i++;
          }
          continue;
        }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) break;
        else if (c === "\n") break; // malformed regex safeguard
      }
      prevTokenType = "value";
      prevChar = "/";
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      emitChar(ch);
      i++;
      while (i < len) {
        const c = src[i];
        emitChar(c);
        i++;
        if (c === "\\") {
          if (i < len) {
            emitChar(src[i]);
            i++;
          }
          continue;
        }
        if (c === quote || c === "\n") break;
      }
      prevTokenType = "value";
      prevChar = quote;
      continue;
    }

    // Template literal (top-level or nested inside `${...}`)
    if (ch === "`") {
      out.push(maskTemplates ? " " : ch);
      i++;
      consumeTemplateChunk();
      continue;
    }

    // Track `{` / `}` depth inside active `${...}` template interpolations
    if (ch === "{" && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1]++;
      emitChar(ch);
      prevTokenType = "punct";
      prevChar = "{";
      i++;
      continue;
    }

    if (ch === "}" && templateBraceStack.length > 0) {
      const top = templateBraceStack[templateBraceStack.length - 1];
      if (top > 1) {
        templateBraceStack[templateBraceStack.length - 1] = top - 1;
        emitChar(ch);
        prevTokenType = "value";
        prevChar = "}";
        i++;
      } else {
        templateBraceStack.pop();
        out.push(maskTemplates ? " " : "}");
        i++;
        consumeTemplateChunk();
      }
      continue;
    }

    // Identifier or keyword
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      while (i < len && /[A-Za-z0-9_$]/.test(src[i])) i++;
      const word = src.slice(start, i);
      emit(word);
      prevTokenType = REGEX_PRECEDING_KEYWORDS.has(word) ? "keyword" : "value";
      prevChar = word[word.length - 1];
      continue;
    }

    // Whitespace
    if (/\s/.test(ch)) {
      out.push(ch);
      if (ch === "\n" && prevChar === ";") prevTokenType = "punct";
      i++;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < len && /[0-9a-fA-FxXoObB._]/.test(src[i])) i++;
      emit(src.slice(start, i));
      prevTokenType = "value";
      prevChar = "0";
      continue;
    }

    // Punctuation
    emitChar(ch);
    if (ch === ")" || ch === "]" || ch === "}") {
      prevTokenType = "value";
    } else if (REGEX_PRECEDING_PUNCT.has(ch)) {
      prevTokenType = "punct";
    } else {
      prevTokenType = "value";
    }
    prevChar = ch;
    i++;
  }

  return out.join("");
}

/**
 * Extract relative static imports/re-exports and literal relative dynamic imports from ESM source.
 * @param {string} src
 * @returns {{ staticImports: Array<{spec: string, line: number}>, dynamicImports: Array<{spec: string, line: number}> }}
 */
export function extractModuleImports(src) {
  const cleaned = stripComments(src, { maskTemplates: true });
  const staticImports = [];
  const dynamicImports = [];
  const seenStatic = new Set();

  // 1) import ... from "./..."  or  export ... from "./..."
  const fromRe = /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?)\s+from\s*["'](\.[^"']+)["']/g;
  let m;
  while ((m = fromRe.exec(cleaned)) !== null) {
    const stmt = m[0];
    if (stmt.includes(";")) {
      const afterSemi = stmt.slice(stmt.lastIndexOf(";") + 1);
      if (!/^\s*(?:import|export)\b/.test(afterSemi)) continue;
    }
    const line = lineAtOffset(cleaned, m.index + m[0].lastIndexOf(m[1]));
    const key = `${line}:${m[1]}`;
    if (!seenStatic.has(key)) {
      seenStatic.add(key);
      staticImports.push({ spec: m[1], line });
    }
  }

  // 2) Side-effect import: import "./..."
  const sideEffectRe = /(?:^|[;\n])\s*import\s*["'](\.[^"']+)["']/g;
  while ((m = sideEffectRe.exec(cleaned)) !== null) {
    const line = lineAtOffset(cleaned, m.index + m[0].lastIndexOf(m[1]));
    const key = `${line}:${m[1]}`;
    if (!seenStatic.has(key)) {
      seenStatic.add(key);
      staticImports.push({ spec: m[1], line });
    }
  }

  // 3) Literal dynamic import("./...")
  const dynRe = /\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g;
  while ((m = dynRe.exec(cleaned)) !== null) {
    const line = lineAtOffset(cleaned, m.index + m[0].lastIndexOf(m[1]));
    dynamicImports.push({ spec: m[1], line });
  }

  return { staticImports, dynamicImports };
}

/**
 * Detect unique directed cycles in a static import adjacency map (`Map<string, string[]>`).
 * @param {Map<string, string[]>} adjacency
 * @returns {string[][]}
 */
export function detectImportCycles(adjacency) {
  const color = new Map(); // 0/undefined = unvisited, 1 = visiting, 2 = done
  const stack = [];
  const cycles = [];
  const seenKeys = new Set();

  function canonicalize(cycle) {
    let minIdx = 0;
    for (let i = 1; i < cycle.length; i++) {
      if (cycle[i] < cycle[minIdx]) minIdx = i;
    }
    return [...cycle.slice(minIdx), ...cycle.slice(0, minIdx)];
  }

  function dfs(node) {
    color.set(node, 1);
    stack.push(node);
    const neighbors = adjacency.get(node) || [];
    for (const next of neighbors) {
      const state = color.get(next) || 0;
      if (state === 1) {
        const startIdx = stack.indexOf(next);
        if (startIdx >= 0) {
          const rawCycle = stack.slice(startIdx);
          const canon = canonicalize(rawCycle);
          const key = canon.join(" -> ");
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push([...canon, canon[0]]);
          }
        }
      } else if (state === 0 && adjacency.has(next)) {
        dfs(next);
      }
    }
    stack.pop();
    color.set(node, 2);
  }

  for (const node of adjacency.keys()) {
    if (!color.get(node)) dfs(node);
  }

  return cycles;
}

/**
 * Validate `system.json` manifest structure and file existence.
 * Missing `styles/warhammer-dbc.css` in code-only repo checkouts is treated as
 * an informational warning (not a hard error), while `styles/automation.css` is
 * explicitly verified present.
 *
 * @param {string} targetDir
 * @param {object} manifest
 */
export function validateManifest(targetDir, manifest) {
  const errors = [];
  const warnings = [];
  const missingFiles = [];
  const missingEsmodules = [];
  const missingStyles = [];
  const missingOptionalStyles = [];
  const missingLanguages = [];

  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    errors.push({ section: "manifest", message: "system.json root is not a JSON object", file: "system.json" });
    return { metrics: null, errors, warnings };
  }

  const esmodules = Array.isArray(manifest.esmodules) ? manifest.esmodules : [];
  const styles = Array.isArray(manifest.styles) ? manifest.styles : [];
  const languages = Array.isArray(manifest.languages) ? manifest.languages : [];
  const packs = Array.isArray(manifest.packs) ? manifest.packs : [];

  for (const rel of esmodules) {
    const full = path.resolve(targetDir, String(rel));
    if (!fs.existsSync(full)) {
      missingFiles.push(rel);
      missingEsmodules.push(rel);
      errors.push({ section: "manifest", message: `Missing esmodule file: ${rel}`, file: "system.json" });
    }
  }

  for (const rel of styles) {
    const normRel = toPosix(rel);
    const full = path.resolve(targetDir, String(rel));
    if (!fs.existsSync(full)) {
      missingFiles.push(rel);
      missingStyles.push(rel);
      if (normRel === "styles/warhammer-dbc.css") {
        // Code-only repo checkouts may omit compiled styles/warhammer-dbc.css; report as warning rather than hard error
        missingOptionalStyles.push(rel);
        warnings.push({
          section: "manifest",
          message: `Optional compiled style missing in code-only checkout: ${rel}`,
          file: "system.json"
        });
      } else {
        errors.push({ section: "manifest", message: `Missing style file: ${rel}`, file: "system.json" });
      }
    }
  }

  // Explicitly verify styles/automation.css is present on disk and listed in manifest
  const automationCssRel = "styles/automation.css";
  const automationStylePresent = fs.existsSync(path.resolve(targetDir, automationCssRel));
  if (!styles.map(toPosix).includes(automationCssRel)) {
    warnings.push({
      section: "manifest",
      message: `system.json styles[] does not list '${automationCssRel}'`,
      file: "system.json"
    });
  }
  if (!automationStylePresent && !missingStyles.map(toPosix).includes(automationCssRel)) {
    missingFiles.push(automationCssRel);
    missingStyles.push(automationCssRel);
    errors.push({
      section: "manifest",
      message: `Missing required style file: ${automationCssRel}`,
      file: "system.json"
    });
  }

  for (const lang of languages) {
    const rel = lang?.path;
    if (!rel) {
      errors.push({ section: "manifest", message: `Language entry '${lang?.lang || "?"}' missing path`, file: "system.json" });
      continue;
    }
    const full = path.resolve(targetDir, String(rel));
    if (!fs.existsSync(full)) {
      missingFiles.push(rel);
      missingLanguages.push(rel);
      errors.push({ section: "manifest", message: `Missing language file: ${rel}`, file: "system.json" });
    }
  }

  const packNames = new Set();
  const duplicatePacks = [];
  const invalidPackTypes = [];
  for (const p of packs) {
    const name = String(p?.name || "").trim();
    if (!name) {
      errors.push({ section: "manifest", message: "Pack entry missing required 'name'", file: "system.json" });
    } else if (packNames.has(name)) {
      duplicatePacks.push(name);
      errors.push({ section: "manifest", message: `Duplicate pack name: '${name}'`, file: "system.json" });
    } else {
      packNames.add(name);
    }

    const type = String(p?.type || "").trim();
    if (!VALID_PACK_TYPES.has(type)) {
      invalidPackTypes.push({ name: name || "?", type: type || "(missing)" });
      errors.push({ section: "manifest", message: `Pack '${name || "?"}' has invalid type '${type || "(missing)"}'`, file: "system.json" });
    }
  }

  // Check packFolders references if present
  const checkFolders = (folders) => {
    for (const f of folders || []) {
      for (const pname of f?.packs || []) {
        if (!packNames.has(pname)) {
          warnings.push({
            section: "manifest",
            message: `packFolder '${f?.name || "?"}' references unknown pack '${pname}'`,
            file: "system.json"
          });
        }
      }
      if (Array.isArray(f?.folders)) checkFolders(f.folders);
    }
  };
  if (Array.isArray(manifest.packFolders)) checkFolders(manifest.packFolders);

  const actorTypesCount = manifest.documentTypes?.Actor ? Object.keys(manifest.documentTypes.Actor).length : 0;
  const itemTypesCount = manifest.documentTypes?.Item ? Object.keys(manifest.documentTypes.Item).length : 0;

  return {
    metrics: {
      id: manifest.id || "",
      version: manifest.version || "",
      compatibility: manifest.compatibility || {},
      esmodulesCount: esmodules.length,
      stylesCount: styles.length,
      languagesCount: languages.length,
      packsCount: packs.length,
      actorTypesCount,
      itemTypesCount,
      automationStylePresent,
      missingFiles,
      missingEsmodules,
      missingStyles,
      missingOptionalStyles,
      missingLanguages,
      duplicatePacks,
      invalidPackTypes
    },
    errors,
    warnings
  };
}

/**
 * Pure cross-check of weapon property definitions and weapon library references.
 * @param {Record<string, object>} weaponPropsRegistry
 * @param {Array<{ source: string, itemName: string, propKeys: string[] }>} entries
 */
export function validateWeaponPropsCrossCheck(weaponPropsRegistry, entries) {
  const errors = [];
  const warnings = [];
  const validKeys = new Set(Object.keys(weaponPropsRegistry || {}));

  for (const [k, def] of Object.entries(weaponPropsRegistry || {})) {
    if (!def || typeof def !== "object") {
      errors.push({ section: "weaponProperties", message: `WEAPON_PROPERTIES['${k}'] is not an object` });
      continue;
    }
    if (def.key !== k) {
      errors.push({ section: "weaponProperties", message: `WEAPON_PROPERTIES['${k}'].key mismatch ('${def.key}')` });
    }
    if (!def.label || !def.en) {
      warnings.push({ section: "weaponProperties", message: `WEAPON_PROPERTIES['${k}'] missing label or en name` });
    }
  }

  const unknownProps = [];
  const sourceCounts = {};
  let totalPropRefs = 0;

  for (const item of entries || []) {
    sourceCounts[item.source] = (sourceCounts[item.source] || 0) + 1;
    for (const key of item.propKeys || []) {
      totalPropRefs++;
      if (!validKeys.has(key)) {
        unknownProps.push({ source: item.source, itemName: item.itemName, key });
        errors.push({
          section: "weaponProperties",
          message: `Unknown weaponProps key '${key}' on '${item.itemName}' (${item.source})`,
          file: item.source
        });
      }
    }
  }

  return {
    metrics: {
      registryCount: validKeys.size,
      weaponsChecked: (entries || []).length,
      totalPropRefs,
      bySource: sourceCounts,
      unknownProps
    },
    errors,
    warnings
  };
}

/**
 * Pure validator for `BOOKS` registry (`module/seed/organize.mjs`) and `system.book` references.
 * @param {Record<string, string>} booksRegistry
 * @param {Array<{ source: string, itemName: string, book: string }>} entries
 */
export function validateBooksCrossCheck(booksRegistry, entries) {
  const errors = [];
  const warnings = [];
  const definedKeys = Object.keys(booksRegistry || {});
  const validBooks = new Set(definedKeys);
  const bookCounts = Object.fromEntries(definedKeys.map(k => [k, 0]));
  const unknownBooks = [];
  const missingExpectedBooks = [];

  for (const exp of EXPECTED_BOOK_KEYS) {
    if (!validBooks.has(exp)) {
      missingExpectedBooks.push(exp);
      errors.push({
        section: "books",
        message: `BOOKS registry missing expected book key '${exp}'`,
        file: "module/seed/organize.mjs"
      });
    }
  }

  for (const [k, label] of Object.entries(booksRegistry || {})) {
    if (typeof label !== "string" || !label.trim()) {
      errors.push({
        section: "books",
        message: `BOOKS['${k}'] missing non-empty Russian title`,
        file: "module/seed/organize.mjs"
      });
    }
  }

  for (const entry of entries || []) {
    const b = String(entry?.book || "").trim();
    if (!b) continue;
    if (!validBooks.has(b)) {
      unknownBooks.push({ source: entry.source, itemName: entry.itemName, book: b });
      errors.push({
        section: "books",
        message: `Unknown book key '${b}' on '${entry.itemName}' (${entry.source})`,
        file: entry.source
      });
    } else {
      bookCounts[b] = (bookCounts[b] || 0) + 1;
    }
  }

  return {
    metrics: {
      definedCount: definedKeys.length,
      definedBooks: definedKeys,
      missingExpectedBooks,
      totalBookRefs: (entries || []).length,
      bookCounts,
      unknownBooks
    },
    errors,
    warnings
  };
}

/**
 * Pure validator for `ELITE_ARCHETYPES`.
 * Recognizes intentionally trait-only elites (`Гемункул`, `Бичеватель`),
 * externally-linked Aeldari elites (`elite-archetypes-aeldari.mjs`), and
 * elites with external progression stages (e.g. `Некрокузнец` in `nightlords-data.mjs`).
 *
 * @param {Array<object>} elites
 * @param {{ traitOnlyElites?: Iterable<string>, externalTalentElites?: Iterable<string> }} [externalContext]
 */
export function validateElites(elites, externalContext = {}) {
  const errors = [];
  const warnings = [];
  const list = Array.isArray(elites) ? elites : [];

  const traitOnlySet = new Set(externalContext.traitOnlyElites ?? DEFAULT_TRAIT_ONLY_ELITES);
  const externalTalentSet = new Set(externalContext.externalTalentElites ?? []);

  const seenNames = new Map();
  const duplicateNames = [];
  const missingReq = [];
  const unparsedReq = [];
  const emptyTraits = [];
  const emptyTalents = [];
  const externalOrTraitOnlyTalents = [];
  const malformedTraits = [];
  const malformedTalents = [];
  let withXpCount = 0;
  let withGmNoteCount = 0;
  let totalTraits = 0;
  let totalTalents = 0;

  const XP_RE = /\d[\d\s]*\s*xp/i;
  const GM_NOTE_RE = /гм|мастер|решени|особо|сюжет|бесплатн|одобрен|gm|narrative|нет/i;

  for (let idx = 0; idx < list.length; idx++) {
    const e = list[idx];
    if (!e || typeof e !== "object") {
      errors.push({ section: "elites", message: `ELITE_ARCHETYPES[${idx}] is not an object` });
      continue;
    }

    const name = typeof e.name === "string" ? e.name.trim() : "";
    if (!name) {
      errors.push({ section: "elites", message: `ELITE_ARCHETYPES[${idx}] missing non-empty name` });
    } else if (seenNames.has(name)) {
      duplicateNames.push(name);
      errors.push({ section: "elites", message: `Duplicate elite archetype name: '${name}'` });
    } else {
      seenNames.set(name, idx);
    }

    const req = typeof e.req === "string" ? e.req.trim() : "";
    if (!req) {
      missingReq.push(name || `#${idx}`);
      warnings.push({ section: "elites", message: `Elite '${name || `#${idx}`}' has empty req` });
    } else if (XP_RE.test(req)) {
      withXpCount++;
    } else if (GM_NOTE_RE.test(req)) {
      withGmNoteCount++;
    } else {
      unparsedReq.push({ name: name || `#${idx}`, req });
      warnings.push({ section: "elites", message: `Elite '${name || `#${idx}`}' req lacks XP cost or GM note: '${req.slice(0, 80)}'` });
    }

    // Traits tuple check: [name: string, text: string]
    const hasInlineTraits = Array.isArray(e.traits) && e.traits.length > 0;
    if (!hasInlineTraits) {
      emptyTraits.push(name || `#${idx}`);
      warnings.push({ section: "elites", message: `Elite '${name || `#${idx}`}' has empty traits[]` });
    } else {
      for (let ti = 0; ti < e.traits.length; ti++) {
        const t = e.traits[ti];
        totalTraits++;
        if (!Array.isArray(t) || t.length < 2 || typeof t[0] !== "string" || !t[0].trim() || typeof t[1] !== "string") {
          malformedTraits.push({ elite: name || `#${idx}`, index: ti });
          errors.push({ section: "elites", message: `Elite '${name || `#${idx}`}' has malformed traits[${ti}] tuple` });
        }
      }
    }

    // Talents tuple check: [name: string, tier: number, req: string, text: string]
    const hasInlineTalents = Array.isArray(e.talents) && e.talents.length > 0;
    if (!hasInlineTalents) {
      if (traitOnlySet.has(name) || externalTalentSet.has(name)) {
        externalOrTraitOnlyTalents.push(name || `#${idx}`);
      } else {
        emptyTalents.push(name || `#${idx}`);
      }
    } else {
      for (let ti = 0; ti < e.talents.length; ti++) {
        const t = e.talents[ti];
        totalTalents++;
        if (
          !Array.isArray(t) ||
          t.length < 4 ||
          typeof t[0] !== "string" || !t[0].trim() ||
          typeof t[1] !== "number" || !Number.isFinite(t[1]) ||
          typeof t[2] !== "string" ||
          typeof t[3] !== "string"
        ) {
          malformedTalents.push({ elite: name || `#${idx}`, index: ti });
          errors.push({ section: "elites", message: `Elite '${name || `#${idx}`}' has malformed talents[${ti}] tuple` });
        }
      }
    }
  }

  if (emptyTalents.length > 0) {
    const sample = emptyTalents.slice(0, 5).join(", ");
    const suffix = emptyTalents.length > 5 ? `, +${emptyTalents.length - 5} more` : "";
    warnings.push({
      section: "elites",
      message: `${emptyTalents.length} elite archetype(s) have empty talents[] without external talent/stage data (${sample}${suffix})`
    });
  }

  return {
    metrics: {
      count: list.length,
      withXpCount,
      withGmNoteCount,
      missingReqCount: missingReq.length,
      unparsedReqCount: unparsedReq.length,
      totalTraits,
      totalTalents,
      emptyTraitsCount: emptyTraits.length,
      emptyTalentsCount: emptyTalents.length,
      externalOrTraitOnlyTalentsCount: externalOrTraitOnlyTalents.length,
      duplicateNames,
      malformedTraitsCount: malformedTraits.length,
      malformedTalentsCount: malformedTalents.length
    },
    errors,
    warnings
  };
}

/**
 * Pure schema validator for `TALENT_MECH`.
 * @param {Record<string, object>} talentMech
 */
export function validateTalentMech(talentMech) {
  const errors = [];
  const warnings = [];
  const invalidEntries = [];
  const keyUsage = {};

  if (!talentMech || typeof talentMech !== "object" || Array.isArray(talentMech)) {
    errors.push({ section: "talentMechanics", message: "TALENT_MECH is not a plain object" });
    return { metrics: { count: 0, keyUsage, invalidEntries }, errors, warnings };
  }

  const entries = Object.entries(talentMech);
  for (const [name, schema] of entries) {
    const issues = [];
    if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
      issues.push("entry is not a plain object");
    } else {
      const keys = Object.keys(schema);
      if (keys.length === 0) issues.push("entry has no mechanic keys");
      for (const k of keys) {
        keyUsage[k] = (keyUsage[k] || 0) + 1;
        if (!ALLOWED_TALENT_MECH_KEYS.has(k)) {
          issues.push(`unknown schema key '${k}'`);
        }
      }

      if ("test" in schema) {
        if (!Array.isArray(schema.test) || schema.test.length === 0) {
          issues.push("'test' must be a non-empty array");
        } else {
          for (let i = 0; i < schema.test.length; i++) {
            const t = schema.test[i];
            if (!t || typeof t !== "object" || Array.isArray(t)) {
              issues.push(`test[${i}] must be an object`);
            } else if (!Array.isArray(t.skill) && !Array.isArray(t.char)) {
              issues.push(`test[${i}] must specify skill[] or char[]`);
            }
          }
        }
      }

      if ("hit" in schema) {
        if (!Array.isArray(schema.hit) || schema.hit.length === 0) {
          issues.push("'hit' must be a non-empty array");
        } else {
          for (let i = 0; i < schema.hit.length; i++) {
            const h = schema.hit[i];
            if (!h || typeof h !== "object" || Array.isArray(h)) {
              issues.push(`hit[${i}] must be an object`);
            } else if (typeof h.mod !== "number" && typeof h.mod !== "function") {
              issues.push(`hit[${i}].mod must be a number or function`);
            }
          }
        }
      }

      if ("roll" in schema && typeof schema.roll !== "function") {
        issues.push("'roll' must be a function");
      }

      if ("toggle" in schema) {
        const g = schema.toggle;
        if (!g || typeof g !== "object" || typeof g.label !== "string" || !g.label.trim() || typeof g.fx !== "function") {
          issues.push("'toggle' must have non-empty string label and function fx");
        }
      }

      if ("aim" in schema) {
        const a = schema.aim;
        if (!a || typeof a !== "object" || (typeof a.melee !== "number" && typeof a.ranged !== "number")) {
          issues.push("'aim' must have numeric melee and/or ranged");
        }
      }

      if ("reroll" in schema && (typeof schema.reroll !== "string" || !schema.reroll.trim())) {
        issues.push("'reroll' must be a non-empty string");
      }

      if ("combatReroll" in schema && typeof schema.combatReroll !== "boolean") {
        issues.push("'combatReroll' must be a boolean");
      }

      if ("psy" in schema && (!schema.psy || typeof schema.psy !== "object" || Array.isArray(schema.psy))) {
        issues.push("'psy' must be a plain object");
      }

      if ("fatigue" in schema && (typeof schema.fatigue !== "string" || !schema.fatigue.trim())) {
        issues.push("'fatigue' must be a non-empty string");
      }

      if ("onAdd" in schema && (!schema.onAdd || typeof schema.onAdd !== "object" || Array.isArray(schema.onAdd))) {
        issues.push("'onAdd' must be a plain object");
      }

      if ("dmgIn" in schema && (!schema.dmgIn || typeof schema.dmgIn !== "object" || Array.isArray(schema.dmgIn))) {
        issues.push("'dmgIn' must be a plain object");
      }

      if ("range" in schema && (typeof schema.range !== "string" || !schema.range.trim())) {
        issues.push("'range' must be a non-empty string");
      }
    }

    if (issues.length > 0) {
      invalidEntries.push({ talent: name, issues });
      errors.push({
        section: "talentMechanics",
        message: `TALENT_MECH['${name}'] invalid schema: ${issues.join("; ")}`
      });
    }
  }

  return {
    metrics: {
      count: entries.length,
      keyUsage,
      invalidEntries
    },
    errors,
    warnings
  };
}

const NAME_EXPR_RE = /(?:^|[^A-Za-z0-9_])(?:[A-Za-z0-9_$]+(?:\?\.|\.)name|name(?!\s*(?:=\s*["']|:(?!:))))(?:$|[^A-Za-z0-9_])/;
const DANGEROUS_INNER_HTML_RE = /(?:^|[^A-Za-z0-9_])(?:[A-Za-z0-9_$]+(?:\?\.|\.)(?:name|description|benefit|notes|bio|biography|target|special|effect|textContent|innerText)|(?:name|rawHtml|userInput)(?!\s*(?:=\s*["']|:(?!:))))(?:$|[^A-Za-z0-9_])/;
const SAFE_CALL_ALL_ARGS = new Set([
  "esc", "escHtml", "escapeHtml", "escapeHTML",
  "cleanHTML", "enrichHTML",
  "tbl", "chip", "chargenIcon", "ixRow", "ixFrame"
]);
const SAFE_CALL_FIRST_ARG = new Set(["nightCard"]);
const NON_EMITTING_METHODS = new Set([
  "has", "includes", "sort", "filter", "find", "some", "every",
  "indexOf", "get", "test", "localeCompare"
]);

const HBS_SAFE_HELPER_RE = /^(?:veilIcon|techIcon|craftIcon|gi)\b/;
const HBS_SAFE_ICON_PROP_RE = /^(?:@root\.)?(?:[A-Za-z0-9_]+\.)*(?:icon|iconHtml|svg|modeIcon|weatherIcon|ico[A-Z][A-Za-z0-9_]*)$/;
const HBS_SAFE_OPTIONS_PROP_RE = /^(?:@root\.)?(?:[A-Za-z0-9_]+\.)*[A-Za-z0-9_]+Options$/;
const HBS_SANITIZED_FIELDS = new Set(["t.benefitHtml", "tr.benefitHtml", "bodyHtml"]);
const HBS_FILE_SCOPED_SAFE = new Map([
  ["templates/actor/parts/tab-abilities.hbs", new Set(["it.html"])],
  ["templates/actor/parts/tab-haemonculus.hbs", new Set(["b"])]
]);

/**
 * Auto-detect simple local escaping arrow helpers defined in a file, e.g.
 * `const row = (k, v) => v ? \`<div>\${esc(v)}</div>\` : "";`.
 */
function detectLocalEscWrappers(cleaned) {
  const out = new Set();
  const re = /\bconst\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*\([^)]*\)\s*=>\s*([^\n;]+)/g;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    if (/\b(?:esc|escHtml|escapeHtml|escapeHTML|cleanHTML)\s*\(/.test(m[2])) {
      out.add(m[1]);
    }
  }
  return out;
}

/**
 * Extract all template literals (including multiline and nested templates) from
 * comment-stripped JS source, returning static chunks and `${...}` interpolations
 * with exact character offsets in `cleaned`.
 */
function extractAllTemplateLiterals(cleaned) {
  const templates = [];
  const len = cleaned.length;
  let i = 0;
  let prevTokenType = "punct";
  let prevChar = "";

  const canStartRegex = () => prevTokenType === "punct" || prevTokenType === "keyword";

  function skipQuoted(quote) {
    i++;
    while (i < len) {
      const c = cleaned[i];
      if (c === "\\") { i += 2; continue; }
      if (c === quote || c === "\n") { i++; break; }
      i++;
    }
  }

  function skipRegex() {
    i++;
    let inClass = false;
    while (i < len) {
      const c = cleaned[i];
      i++;
      if (c === "\\") { if (i < len) i++; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) break;
      else if (c === "\n") break;
    }
  }

  function scanTemplate(startPos) {
    const chunks = [];
    const interps = [];
    let chunkStart = i;
    while (i < len) {
      const ch = cleaned[i];
      const next = i + 1 < len ? cleaned[i + 1] : "";
      if (ch === "\\") { i += 2; continue; }
      if (ch === "$" && next === "{") {
        chunks.push(cleaned.slice(chunkStart, i));
        const interpOffset = i;
        i += 2;
        const exprStart = i;
        let depth = 1;
        let subPrev = "punct";
        while (i < len && depth > 0) {
          const c = cleaned[i];
          if (c === "'" || c === '"') {
            skipQuoted(c);
            subPrev = "value";
            continue;
          }
          if (c === "/" && (subPrev === "punct" || subPrev === "keyword")) {
            skipRegex();
            subPrev = "value";
            continue;
          }
          if (c === "`") {
            const nestedStart = i;
            i++;
            scanTemplate(nestedStart);
            subPrev = "value";
            continue;
          }
          if (c === "{") { depth++; subPrev = "punct"; i++; continue; }
          if (c === "}") {
            depth--;
            if (depth === 0) break;
            subPrev = "value";
            i++;
            continue;
          }
          if (/[A-Za-z_$]/.test(c)) {
            const ws = i;
            while (i < len && /[A-Za-z0-9_$]/.test(cleaned[i])) i++;
            subPrev = REGEX_PRECEDING_KEYWORDS.has(cleaned.slice(ws, i)) ? "keyword" : "value";
            continue;
          }
          if (/\s/.test(c)) { i++; continue; }
          if (/[0-9]/.test(c)) {
            while (i < len && /[0-9a-fA-FxXoObB._]/.test(cleaned[i])) i++;
            subPrev = "value";
            continue;
          }
          subPrev = (c === ")" || c === "]" || c === "}") ? "value" : (REGEX_PRECEDING_PUNCT.has(c) ? "punct" : "value");
          i++;
        }
        const exprEnd = i;
        interps.push({ offset: interpOffset, expr: cleaned.slice(exprStart, exprEnd) });
        if (i < len && cleaned[i] === "}") i++;
        chunkStart = i;
        continue;
      }
      if (ch === "`") {
        chunks.push(cleaned.slice(chunkStart, i));
        i++;
        templates.push({ start: startPos, end: i, chunks, interps });
        return;
      }
      i++;
    }
  }

  while (i < len) {
    const ch = cleaned[i];
    if (ch === "'" || ch === '"') {
      skipQuoted(ch);
      prevTokenType = "value";
      prevChar = ch;
      continue;
    }
    if (ch === "/" && canStartRegex()) {
      skipRegex();
      prevTokenType = "value";
      prevChar = "/";
      continue;
    }
    if (ch === "`") {
      const startPos = i;
      i++;
      scanTemplate(startPos);
      prevTokenType = "value";
      prevChar = "`";
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const ws = i;
      while (i < len && /[A-Za-z0-9_$]/.test(cleaned[i])) i++;
      const word = cleaned.slice(ws, i);
      prevTokenType = REGEX_PRECEDING_KEYWORDS.has(word) ? "keyword" : "value";
      prevChar = word[word.length - 1];
      continue;
    }
    if (/\s/.test(ch)) {
      if (ch === "\n" && prevChar === ";") prevTokenType = "punct";
      i++;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      while (i < len && /[0-9a-fA-FxXoObB._]/.test(cleaned[i])) i++;
      prevTokenType = "value";
      prevChar = "0";
      continue;
    }
    prevTokenType = (ch === ")" || ch === "]" || ch === "}") ? "value" : (REGEX_PRECEDING_PUNCT.has(ch) ? "punct" : "value");
    prevChar = ch;
    i++;
  }
  return templates;
}

/**
 * Strip nested template literals from an outer `${...}` expression so each
 * nested template is audited independently without double-reporting.
 */
function stripNestedTemplates(expr) {
  let out = "";
  let i = 0;
  const n = expr.length;
  function consumeTpl() {
    while (i < n) {
      const c = expr[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "$" && expr[i + 1] === "{") {
        i += 2;
        let depth = 1;
        while (i < n && depth > 0) {
          const ch = expr[i];
          if (ch === "'" || ch === '"') {
            const q = ch; i++;
            while (i < n) { if (expr[i] === "\\") { i += 2; continue; } if (expr[i] === q || expr[i] === "\n") { i++; break; } i++; }
            continue;
          }
          if (ch === "`") { i++; consumeTpl(); continue; }
          if (ch === "{") depth++;
          else if (ch === "}") depth--;
          i++;
        }
        continue;
      }
      if (c === "`") { i++; return; }
      i++;
    }
  }
  while (i < n) {
    const c = expr[i];
    if (c === "'" || c === '"') {
      const q = c;
      out += c;
      i++;
      while (i < n) {
        if (expr[i] === "\\") { out += expr.slice(i, i + 2); i += 2; continue; }
        out += expr[i];
        if (expr[i] === q || expr[i] === "\n") { i++; break; }
        i++;
      }
      continue;
    }
    if (c === "`") {
      i++;
      consumeTpl();
      out += " __TPL__ ";
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/**
 * Extract only executable JS code parts from an expression (masking quoted strings
 * and static template literal chunks, while retaining all `${...}` interpolations).
 */
function extractDynamicCodeParts(expr) {
  let out = "";
  let i = 0;
  const n = expr.length;
  function scanTpl() {
    while (i < n) {
      const c = expr[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "$" && expr[i + 1] === "{") {
        i += 2;
        out += " ";
        let depth = 1;
        while (i < n && depth > 0) {
          const ch = expr[i];
          if (ch === "'" || ch === '"') {
            const q = ch; i++;
            while (i < n) { if (expr[i] === "\\") { i += 2; continue; } if (expr[i] === q || expr[i] === "\n") { i++; break; } i++; }
            out += " __STR__ ";
            continue;
          }
          if (ch === "`") { i++; scanTpl(); continue; }
          if (ch === "{") { depth++; out += ch; i++; continue; }
          if (ch === "}") { depth--; if (depth > 0) out += ch; i++; continue; }
          out += ch;
          i++;
        }
        out += " ";
        continue;
      }
      if (c === "`") { i++; return; }
      i++;
    }
  }
  while (i < n) {
    const c = expr[i];
    if (c === "'" || c === '"') {
      const q = c; i++;
      while (i < n) { if (expr[i] === "\\") { i += 2; continue; } if (expr[i] === q || expr[i] === "\n") { i++; break; } i++; }
      out += " __STR__ ";
      continue;
    }
    if (c === "`") { i++; scanTpl(); continue; }
    out += c;
    i++;
  }
  return out;
}

/**
 * Strip balanced calls to known HTML-escaping wrappers and non-emitting
 * predicate/comparator methods (`.sort()`, `.filter()`, `.has()`, etc.)
 * so mixed expressions like `${esc(a.name) + b.name}` STILL flag `b.name`.
 */
function stripSafeAndPredicateCalls(expr, extraSafe = new Set()) {
  const safeAll = new Set([...SAFE_CALL_ALL_ARGS, ...extraSafe]);
  let out = "";
  let i = 0;
  const n = expr.length;
  while (i < n) {
    if (expr[i] === "'" || expr[i] === '"') {
      const q = expr[i];
      out += expr[i++];
      while (i < n) {
        if (expr[i] === "\\") { out += expr.slice(i, i + 2); i += 2; continue; }
        out += expr[i];
        if (expr[i] === q || expr[i] === "\n") { i++; break; }
        i++;
      }
      continue;
    }
    if (/[A-Za-z_$]/.test(expr[i])) {
      const start = i;
      while (i < n && /[A-Za-z0-9_$]/.test(expr[i])) i++;
      const word = expr.slice(start, i);
      const isMethod = start > 0 && expr[start - 1] === ".";
      let j = i;
      while (j < n && /\s/.test(expr[j])) j++;
      if (expr[j] === "(" && (safeAll.has(word) || SAFE_CALL_FIRST_ARG.has(word) || (isMethod && (NON_EMITTING_METHODS.has(word) || word === "map" || word === "flatMap")))) {
        let depth = 1;
        j++;
        const argsStart = j;
        let firstComma = -1;
        while (j < n && depth > 0) {
          const c = expr[j];
          if (c === "'" || c === '"' || c === "`") {
            const q = c; j++;
            while (j < n) {
              if (expr[j] === "\\") { j += 2; continue; }
              if (expr[j] === q) { j++; break; }
              j++;
            }
            continue;
          }
          if (c === "(") depth++;
          else if (c === ")") depth--;
          else if (c === "," && depth === 1 && firstComma < 0) firstComma = j;
          j++;
        }
        const innerArgs = expr.slice(argsStart, j - 1);
        if (isMethod && (word === "map" || word === "flatMap")) {
          // If the `.map(...)` callback solely returns a nested template literal (`__TPL__`),
          // that nested template is already scanned independently; don't false-positive on
          // arrow parameter names (`name => __TPL__`) or local setup vars (`const name = ...; return __TPL__;`).
          const returnsOnlyNestedTpl =
            /=>\s*(?:\(\s*)?__TPL__(?:\s*\))?\s*$/.test(innerArgs) ||
            /=>\s*\{[\s\S]*\breturn\s+__TPL__\s*;?\s*\}\s*$/.test(innerArgs);
          if (returnsOnlyNestedTpl) {
            out += `${word}(__TPL__)`;
            i = j;
            continue;
          }
          // Otherwise, inspect inside `.map(...)` normally (e.g. `.map(x => x.name)` WILL be caught!).
          out += word;
          continue;
        }
        if (SAFE_CALL_FIRST_ARG.has(word)) {
          const rest = firstComma >= 0 ? expr.slice(firstComma + 1, j - 1) : "";
          out += rest ? `(__SAFE__, ${stripSafeAndPredicateCalls(rest, extraSafe)})` : " __SAFE__ ";
        } else {
          out += isMethod ? `${word}()` : " __SAFE__ ";
        }
        i = j;
        continue;
      }
      out += word;
      continue;
    }
    out += expr[i++];
  }
  return out;
}

/**
 * Determine whether `offset` on `line` lies inside an active call to a known
 * HTML-escaping wrapper (any arg for `esc`/`tbl`/`chip`/`chargenIcon`, or arg 0
 * for `nightCard(title, body)`).
 */
function isInsideSafeWrapperCall(line, offset, extraSafe = new Set()) {
  const callStack = [];
  let inTemplate = false;
  for (let i = 0; i < offset; i++) {
    const ch = line[i];
    if (inTemplate) {
      if (ch === "\\") { i++; continue; }
      if (ch === "`") { inTemplate = false; continue; }
      continue;
    }
    if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      while (i < offset) {
        if (line[i] === "\\") { i += 2; continue; }
        if (line[i] === q) break;
        i++;
      }
      continue;
    }
    if (ch === "`") {
      inTemplate = true;
      continue;
    }
    if (ch === "(") {
      let j = i - 1;
      while (j >= 0 && /\s/.test(line[j])) j--;
      const end = j + 1;
      while (j >= 0 && /[A-Za-z0-9_$]/.test(line[j])) j--;
      const fnName = line.slice(j + 1, end);
      callStack.push({ name: fnName, argIdx: 0 });
      continue;
    }
    if (ch === ")") {
      if (callStack.length > 0) callStack.pop();
      continue;
    }
    if (ch === "," && callStack.length > 0) {
      callStack[callStack.length - 1].argIdx++;
    }
  }
  return callStack.some(c =>
    SAFE_CALL_ALL_ARGS.has(c.name) || extraSafe.has(c.name) || (SAFE_CALL_FIRST_ARG.has(c.name) && c.argIdx === 0)
  );
}

/**
 * Find the top-level ternary `?` operator in `rawExpr`, ignoring optional
 * chaining (`?.`), nullish coalescing (`??`), and quoted literals.
 */
function findTernaryQuestion(rawExpr) {
  let expr = rawExpr.trim();
  while (expr.startsWith("(") && expr.endsWith(")")) {
    let depth = 0;
    let wrapsAll = true;
    for (let i = 0; i < expr.length; i++) {
      const c = expr[i];
      if (c === "'" || c === '"' || c === "`") {
        const q = c;
        i++;
        while (i < expr.length) {
          if (expr[i] === "\\") { i += 2; continue; }
          if (expr[i] === q) break;
          i++;
        }
        continue;
      }
      if (c === "(") depth++;
      else if (c === ")") {
        depth--;
        if (depth === 0 && i < expr.length - 1) { wrapsAll = false; break; }
      }
    }
    if (!wrapsAll) break;
    expr = expr.slice(1, -1).trim();
  }

  let paren = 0;
  let bracket = 0;
  let brace = 0;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    const next = expr[i + 1] || "";
    const prev = i > 0 ? expr[i - 1] : "";
    if (ch === "'" || ch === '"' || ch === "`") {
      const q = ch;
      i++;
      while (i < expr.length) {
        if (expr[i] === "\\") { i += 2; continue; }
        if (expr[i] === q) break;
        i++;
      }
      continue;
    }
    if (ch === "(") paren++;
    else if (ch === ")" && paren > 0) paren--;
    else if (ch === "[") bracket++;
    else if (ch === "]" && bracket > 0) bracket--;
    else if (ch === "{") brace++;
    else if (ch === "}" && brace > 0) brace--;
    else if (ch === "?" && paren === 0 && bracket === 0 && brace === 0) {
      if (next === "." || next === "?" || prev === "?") continue;
      return { expr, idx: i };
    }
  }
  return { expr, idx: -1 };
}

/** Strip Handlebars comments `{{!-- ... --}}` and `{{! ... }}` preserving line breaks. */
function stripHbsComments(src) {
  return String(src || "")
    .replace(/\{\{!--[\s\S]*?--\}\}/g, m => m.replace(/[^\r\n]/g, " "))
    .replace(/\{\{![^}]*\}\}/g, m => m.replace(/[^\r\n]/g, " "));
}

/** Check whether a Handlebars `{{{expr}}}` triple-stache is an explicitly safe helper/icon/sanitized field. */
function isSafeHbsTripleStache(expr, relPath) {
  const e = String(expr || "").trim();
  if (!e) return true;
  if (HBS_SAFE_HELPER_RE.test(e)) return true;
  if (HBS_SAFE_ICON_PROP_RE.test(e)) return true;
  if (HBS_SAFE_OPTIONS_PROP_RE.test(e)) return true;
  if (HBS_SANITIZED_FIELDS.has(e)) return true;
  const scoped = HBS_FILE_SCOPED_SAFE.get(toPosix(relPath));
  if (scoped && scoped.has(e)) return true;
  return false;
}

/**
 * Heuristic XSS scanner across `.mjs` and `.hbs` sources:
 * 1. Single-line AND multiline HTML template literals containing unescaped `${...name}`
 *    (catching mixed expressions like `${esc(a.name) + b.name}`).
 * 2. Unescaped `.innerHTML =` / `.insertAdjacentHTML(...)` with dynamic user/doc fields.
 * 3. Dangerous unescaped `{{{...}}}` triple-stache outputs in `.hbs` templates
 *    (allowing safe SVG/icon helpers, `<option>` builders, and audited pre-sanitized fields).
 *
 * @param {Array<{ relPath: string, content: string }>} files
 * @param {{ hbsFiles?: Array<{ relPath: string, content: string }> }} [opts]
 */
export function scanXssHeuristics(files, { hbsFiles = [] } = {}) {
  const hits = [];
  const fileMap = new Map();
  const seenLoc = new Set();
  const byKind = { htmlTemplate: 0, innerHtml: 0, hbsTripleStache: 0 };

  const recordHit = (relPath, lineNum, kind, expr, snippet) => {
    const normRel = toPosix(relPath);
    const key = `${normRel}:${lineNum}:${kind}`;
    if (seenLoc.has(key)) return;
    seenLoc.add(key);
    hits.push({
      file: normRel,
      line: lineNum,
      location: `${normRel}:${lineNum}`,
      kind,
      expr,
      snippet: String(snippet || "").trim().slice(0, 120)
    });
    if (kind === "html-template") byKind.htmlTemplate++;
    else if (kind === "inner-html") byKind.innerHtml++;
    else if (kind === "hbs-triple-stache") byKind.hbsTripleStache++;

    const rec = fileMap.get(normRel) || { file: normRel, count: 0, lines: [] };
    rec.count++;
    rec.lines.push(lineNum);
    fileMap.set(normRel, rec);
  };

  const mjsList = [];
  const hbsList = [...(hbsFiles || [])];
  for (const f of files || []) {
    if (toPosix(f?.relPath).endsWith(".hbs")) hbsList.push(f);
    else mjsList.push(f);
  }

  for (const { relPath, content } of mjsList) {
    const raw = String(content || "");
    const rawLines = raw.split(/\r?\n/);
    const cleaned = stripComments(raw);
    const localWrappers = detectLocalEscWrappers(cleaned);

    // 1) Single-line & multiline HTML template literals
    const templates = extractAllTemplateLiterals(cleaned);
    const tplHitLines = new Set();
    for (const tpl of templates) {
      const staticHtml = tpl.chunks.join("");
      if (!/<[a-zA-Z][a-zA-Z0-9-]*(?:\s|>|\/)/.test(staticHtml)) continue;
      for (const interp of tpl.interps) {
        const rawExpr = interp.expr.trim();
        if (!rawExpr) continue;
        const withoutNested = stripNestedTemplates(rawExpr);
        const { expr: unwrapped, idx: ternaryIdx } = findTernaryQuestion(withoutNested);
        if (/^[^{}]*(?:===|!==|==|!=)[^{}]*$/.test(unwrapped) && ternaryIdx < 0) continue;
        const targetExpr = ternaryIdx >= 0 ? unwrapped.slice(ternaryIdx + 1) : unwrapped;
        const residual = stripSafeAndPredicateCalls(targetExpr, localWrappers);
        if (!NAME_EXPR_RE.test(residual)) continue;

        const lineNum = lineAtOffset(cleaned, interp.offset);
        const lineStart = cleaned.lastIndexOf("\n", interp.offset - 1) + 1;
        const linePrefixEnd = cleaned.indexOf("\n", interp.offset);
        const curLine = cleaned.slice(lineStart, linePrefixEnd < 0 ? cleaned.length : linePrefixEnd);
        const col = interp.offset - lineStart;
        if (isInsideSafeWrapperCall(curLine, col, localWrappers)) continue;
        // Also check enclosing call right before the template literal start (for multiline args)
        const tplLineStart = cleaned.lastIndexOf("\n", tpl.start - 1) + 1;
        const tplLine = cleaned.slice(tplLineStart, tpl.start);
        if (isInsideSafeWrapperCall(tplLine, tplLine.length, localWrappers)) continue;

        tplHitLines.add(lineNum);
        recordHit(relPath, lineNum, "html-template", rawExpr.replace(/\s+/g, " ").slice(0, 100), rawLines[lineNum - 1] || "");
      }
    }

    // 2) Unescaped .innerHTML = / .insertAdjacentHTML(...) with dynamic variables
    const sinkRe = /\.(?:innerHTML\s*\+?=\s*|insertAdjacentHTML\s*\(\s*["'][^"']+["']\s*,\s*)/g;
    let sm;
    while ((sm = sinkRe.exec(cleaned)) !== null) {
      const rhsStart = sm.index + sm[0].length;
      let i = rhsStart;
      let paren = 0, brace = 0, bracket = 0;
      while (i < cleaned.length) {
        const c = cleaned[i];
        if (c === "'" || c === '"') {
          const q = c; i++;
          while (i < cleaned.length) {
            if (cleaned[i] === "\\") { i += 2; continue; }
            if (cleaned[i] === q || cleaned[i] === "\n") { i++; break; }
            i++;
          }
          continue;
        }
        if (c === "`") {
          i++;
          let td = 0;
          while (i < cleaned.length) {
            if (cleaned[i] === "\\") { i += 2; continue; }
            if (cleaned[i] === "$" && cleaned[i + 1] === "{") { td++; i += 2; continue; }
            if (td > 0 && cleaned[i] === "{") { td++; i++; continue; }
            if (td > 0 && cleaned[i] === "}") { td--; i++; continue; }
            if (td === 0 && cleaned[i] === "`") { i++; break; }
            i++;
          }
          continue;
        }
        if (c === "(") paren++;
        else if (c === ")") { if (paren === 0) break; paren--; }
        else if (c === "{") brace++;
        else if (c === "}") { if (brace === 0) break; brace--; }
        else if (c === "[") bracket++;
        else if (c === "]") { if (bracket === 0) break; bracket--; }
        else if (c === ";" && paren === 0 && brace === 0 && bracket === 0) break;
        i++;
      }
      const rhs = cleaned.slice(rhsStart, i).trim();
      if (!rhs) continue;
      const dynCode = extractDynamicCodeParts(rhs);
      const residual = stripSafeAndPredicateCalls(dynCode, localWrappers);
      if (!DANGEROUS_INNER_HTML_RE.test(residual)) continue;
      const lineNum = lineAtOffset(cleaned, sm.index);
      if (tplHitLines.has(lineNum)) continue;
      recordHit(relPath, lineNum, "inner-html", rhs.replace(/\s+/g, " ").slice(0, 100), rawLines[lineNum - 1] || "");
    }
  }

  // 3) Handlebars `.hbs` dangerous triple-stache `{{{...}}}`
  for (const { relPath, content } of hbsList) {
    const raw = String(content || "");
    const rawLines = raw.split(/\r?\n/);
    const cleanHbs = stripHbsComments(raw);
    const tripleRe = /\{\{\{([^}]+)\}\}\}/g;
    let tm;
    while ((tm = tripleRe.exec(cleanHbs)) !== null) {
      const expr = tm[1].trim();
      if (isSafeHbsTripleStache(expr, relPath)) continue;
      const lineNum = lineAtOffset(cleanHbs, tm.index);
      recordHit(relPath, lineNum, "hbs-triple-stache", `{{{${expr}}}}`, rawLines[lineNum - 1] || "");
    }
  }

  const perFile = [...fileMap.values()].sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));
  return {
    totalHits: hits.length,
    filesAffected: perFile.length,
    hbsFilesScanned: hbsList.length,
    byKind,
    perFile,
    hits
  };
}

/**
 * Strip CSS block comments (`/* ... *\/`) preserving newlines and string literals.
 */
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

/**
 * Pure validator checking that every `var(--c-*)` / `var(--cr-*)` reference
 * across stylesheets exists in `tokens.css`.
 *
 * @param {string} tokensCss
 * @param {Array<{ relPath: string, content: string }>} cssFiles
 */
export function validateCssTokensFromSources(tokensCss, cssFiles) {
  const errors = [];
  const warnings = [];
  const definedTokens = new Set();
  const cleanTokens = stripCssComments(String(tokensCss || ""));
  for (const m of cleanTokens.matchAll(/(--(?:c|cr)-[a-z0-9-]+)\s*:\s*([^;{}]+)(?:;|(?=\}))/gi)) {
    definedTokens.add(m[1]);
  }

  const undefinedTokens = [];
  let totalRefs = 0;
  for (const { relPath, content } of cssFiles || []) {
    const clean = stripCssComments(String(content || ""));
    const normRel = toPosix(relPath);
    for (const m of clean.matchAll(/var\(\s*(--(?:c|cr)-[a-z0-9-]+)(?:\s*,|\s*\))/gi)) {
      totalRefs++;
      const tok = m[1];
      if (!definedTokens.has(tok)) {
        const line = lineAtOffset(clean, m.index);
        undefinedTokens.push({ file: normRel, line, token: tok });
        errors.push({
          section: "cssTokens",
          message: `Undefined CSS custom property '${tok}' (missing from styles/themes/tokens.css)`,
          file: normRel,
          line
        });
      }
    }
  }

  return {
    metrics: {
      definedCount: definedTokens.size,
      cssFilesScanned: (cssFiles || []).length,
      totalRefs,
      undefinedTokens
    },
    errors,
    warnings
  };
}

/**
 * Pure validator verifying every key in `ITEM_PATCHES` resolves to a real item
 * in the corresponding library (accounting for renames via `patch.name` already
 * applied on module import).
 *
 * @param {Record<string, Record<string, object>>} itemPatches
 * @param {Map<string, Set<string>>} keysByPack
 */
export function validateItemPatches(itemPatches, keysByPack) {
  const errors = [];
  const warnings = [];
  const deadKeys = [];
  let checked = 0;

  for (const [pack, map] of Object.entries(itemPatches || {})) {
    const keys = keysByPack.get(pack);
    if (!keys) {
      deadKeys.push({ pack, key: "(unknown pack)" });
      warnings.push({
        section: "catalog",
        message: `ITEM_PATCHES references unknown pack '${pack}'`,
        file: "module/constants/catalog/item-patches.mjs"
      });
      continue;
    }
    for (const [patchKey, patchVal] of Object.entries(map || {})) {
      checked++;
      if (keys.has(patchKey)) continue;
      let matchedViaRename = false;
      if (patchVal?.name) {
        const parts = patchKey.split("|");
        if (parts.length === 2 && keys.has(`${parts[0]}|${patchVal.name}`)) matchedViaRename = true;
        else if (parts.length === 3 && keys.has(`${parts[0]}|${patchVal.name}|${parts[2]}`)) matchedViaRename = true;
        else if (keys.has(patchVal.name)) matchedViaRename = true;
      }
      if (!matchedViaRename) {
        deadKeys.push({ pack, key: patchKey });
      }
    }
  }

  if (deadKeys.length > 0) {
    const sample = deadKeys.slice(0, 5).map(d => `${d.pack}:${d.key}`).join(", ");
    const suffix = deadKeys.length > 5 ? `, +${deadKeys.length - 5} more` : "";
    warnings.push({
      section: "catalog",
      message: `${deadKeys.length} dead ITEM_PATCHES key(s) do not match any library item (${sample}${suffix})`,
      file: "module/constants/catalog/item-patches.mjs"
    });
  }

  return {
    metrics: {
      checked,
      deadCount: deadKeys.length,
      deadKeys
    },
    errors,
    warnings
  };
}

/**
 * Scan module sources for Foundry v14 readiness metrics:
 * - jQuery `.find(` selector calls & `$(` calls
 * - `WhDialog` vs raw `new Dialog(` (AppV1) & `DialogV2`
 * - `Hooks.on("ready")` / `Hooks.once("ready")` & `Hooks.on("updateActor")`
 * - Deprecated `Hooks.on("renderChatMessage")` / `Hooks.once("renderChatMessage")`
 *
 * @param {Array<{ relPath: string, content: string }>} files
 */
export function scanV14Readiness(files) {
  let jqueryFind = 0;
  let jqueryFindAll = 0;
  let jqueryDollar = 0;
  let whDialog = 0;
  let whDialogFiles = 0;
  let rawNewDialog = 0;
  let dialogV2 = 0;
  let hooksReadyOn = 0;
  let hooksReadyOnce = 0;
  let hooksUpdateActorOn = 0;
  let hooksUpdateActorOnce = 0;
  let deprecatedRenderChatMessage = 0;
  const rawNewDialogFiles = [];
  const deprecatedRenderChatMessageFiles = [];

  const cleanedFiles = (files || []).map(f => ({
    relPath: toPosix(f.relPath),
    clean: stripComments(String(f.content || ""))
  }));

  const whDialogReexporters = new Set();
  for (const { relPath, clean } of cleanedFiles) {
    if (/\bexport\s*\{[^}]*\bWhDialog\s+as\s+Dialog\b[^}]*\}/.test(clean)) {
      whDialogReexporters.add(relPath);
    }
  }

  for (const { relPath, clean } of cleanedFiles) {
    const isDialogAdapter = relPath.endsWith("helpers/dialog.mjs");

    const jqFindMatches = clean.match(/(?:\.find\s*\(\s*["'`]|(?:\bhtml|\$\w*)\.find\s*\()/g);
    jqueryFind += jqFindMatches ? jqFindMatches.length : 0;

    const allFindMatches = clean.match(/\.find\s*\(/g);
    jqueryFindAll += allFindMatches ? allFindMatches.length : 0;

    const dollarMatches = clean.match(/(?:^|[^A-Za-z0-9_$.])\$\s*\(/gm);
    jqueryDollar += dollarMatches ? dollarMatches.length : 0;

    let localDialogIsWh = /\bimport\s*\{[^}]*\bWhDialog\s+as\s+Dialog\b[^}]*\}/.test(clean);
    if (!localDialogIsWh && whDialogReexporters.size > 0) {
      const dialogImpRe = /\bimport\s*\{[^}]*\bDialog\b[^}]*\}\s*from\s*["'](\.[^"']+)["']/g;
      let dm;
      while ((dm = dialogImpRe.exec(clean)) !== null) {
        const resolvedRel = toPosix(path.posix.normalize(path.posix.join(path.posix.dirname(relPath), dm[1])));
        if (whDialogReexporters.has(resolvedRel)) {
          localDialogIsWh = true;
          break;
        }
      }
    }

    const rawDlgMatches = clean.match(/\b(?:new\s+Dialog|Dialog\.(?:confirm|prompt))\s*\(/g);
    const newDlgCount = rawDlgMatches ? rawDlgMatches.length : 0;

    if (!isDialogAdapter) {
      const whRefsTotal = (clean.match(/\bWhDialog\b/g) || []).length;
      const whDeclRefs = (clean.match(/\b(?:import|export)\s*\{[^}]*\bWhDialog\b[^}]*\}/g) || []).length;
      const directWhRefs = Math.max(0, whRefsTotal - whDeclRefs);
      const aliasedWhCalls = localDialogIsWh ? newDlgCount : 0;
      const fileWhCount = directWhRefs + aliasedWhCalls;
      if (fileWhCount > 0) {
        whDialog += fileWhCount;
        whDialogFiles++;
      }

      const v2Matches = clean.match(/\bDialogV2\b/g);
      dialogV2 += v2Matches ? v2Matches.length : 0;
    }

    if (!localDialogIsWh && newDlgCount > 0) {
      rawNewDialog += newDlgCount;
      rawNewDialogFiles.push({ file: relPath, count: newDlgCount });
    }

    hooksReadyOn += (clean.match(/\bHooks\.on\s*\(\s*["']ready["']/g) || []).length;
    hooksReadyOnce += (clean.match(/\bHooks\.once\s*\(\s*["']ready["']/g) || []).length;
    hooksUpdateActorOn += (clean.match(/\bHooks\.on\s*\(\s*["']updateActor["']/g) || []).length;
    hooksUpdateActorOnce += (clean.match(/\bHooks\.once\s*\(\s*["']updateActor["']/g) || []).length;

    const depChatMatches = clean.match(/\bHooks\.(?:on|once)\s*\(\s*["']renderChatMessage["']/g);
    const depChatCount = depChatMatches ? depChatMatches.length : 0;
    if (depChatCount > 0) {
      deprecatedRenderChatMessage += depChatCount;
      deprecatedRenderChatMessageFiles.push({ file: relPath, count: depChatCount });
    }
  }

  rawNewDialogFiles.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));
  deprecatedRenderChatMessageFiles.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));

  return {
    jqueryFind,
    jqueryFindAll,
    jqueryDollar,
    whDialog,
    whDialogFiles,
    rawNewDialog,
    dialogV2,
    rawNewDialogFiles,
    hooksReadyOn,
    hooksReadyOnce,
    hooksReadyTotal: hooksReadyOn + hooksReadyOnce,
    hooksUpdateActorOn,
    hooksUpdateActorOnce,
    hooksUpdateActorTotal: hooksUpdateActorOn + hooksUpdateActorOnce,
    deprecatedRenderChatMessage,
    deprecatedRenderChatMessageFiles
  };
}

/**
 * Recursively collect files with extension `ext` under `dir` (read-only).
 */
function walkFilesByExt(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFilesByExt(full, ext, out);
    else if (ent.isFile() && ent.name.endsWith(ext)) out.push(full);
  }
  return out;
}

/**
 * Recursively collect `.mjs` files under `dir` (read-only).
 */
function walkMjsFiles(dir, out = []) {
  return walkFilesByExt(dir, ".mjs", out);
}

/**
 * Extract property keys from an array of strings or `{ key }` objects.
 */
function extractPropKeys(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map(p => (typeof p === "string" ? p : p?.key)).filter(Boolean);
}

/**
 * Recursively extract inline weapon `weaponProps` keys from bestiary/nested objects.
 */
function collectRecursiveWeaponProps(node, source, ctxName, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const el of node) collectRecursiveWeaponProps(el, source, ctxName, out);
    return;
  }
  const label = typeof node.name === "string" && node.name.trim()
    ? (ctxName && ctxName !== node.name ? `${ctxName} > ${node.name}` : node.name)
    : ctxName;

  if (Array.isArray(node.weaponProps)) {
    const propKeys = extractPropKeys(node.weaponProps);
    out.push({ source, itemName: label || "(unnamed)", propKeys });
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "weaponProps") continue;
    if (v && typeof v === "object") collectRecursiveWeaponProps(v, source, label, out);
  }
}

/**
 * Dynamically import an ESM file from `targetDir` (read-only).
 */
async function safeImport(fullPath) {
  if (!fs.existsSync(fullPath)) return { missing: true, mod: null, error: null };
  try {
    const mod = await import(pathToFileURL(fullPath).href);
    return { missing: false, mod, error: null };
  } catch (err) {
    return { missing: false, mod: null, error: err };
  }
}

/**
 * Run the full read-only audit against a Warhammer DBC system directory.
 * @param {string} [targetDir]
 */
export async function auditSystem(targetDir = DEFAULT_TARGET_DIR) {
  const startedAt = Date.now();
  const root = path.resolve(targetDir);
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    errors.push({ section: "system", message: `Target directory does not exist: ${root}` });
    return {
      targetDir: root,
      timestamp: new Date().toISOString(),
      ok: false,
      errors,
      warnings,
      sections: {},
      durationMs: Date.now() - startedAt
    };
  }

  // ── 1. Manifest & File Integrity (system.json) ──────────────────────────
  let manifestMetrics = null;
  let manifestData = null;
  const manifestPath = path.join(root, "system.json");
  if (!fs.existsSync(manifestPath)) {
    errors.push({ section: "manifest", message: "Missing system.json at target root", file: "system.json" });
  } else {
    try {
      manifestData = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      const res = validateManifest(root, manifestData);
      manifestMetrics = res.metrics;
      errors.push(...res.errors);
      warnings.push(...res.warnings);
    } catch (err) {
      errors.push({ section: "manifest", message: `Invalid JSON in system.json: ${err.message}`, file: "system.json" });
    }
  }

  // ── 2. Static Import Graph & Circular Dependency Detector ───────────────
  const moduleDir = path.join(root, "module");
  const moduleMjsAbs = walkMjsFiles(moduleDir);
  const scanSet = new Set(moduleMjsAbs);

  for (const rel of manifestData?.esmodules || []) {
    const full = path.resolve(root, String(rel));
    if (fs.existsSync(full) && full.endsWith(".mjs")) scanSet.add(full);
  }

  const allFilesToScan = [...scanSet].sort();
  const moduleFileCache = []; // Only `module/**/*.mjs` for XSS / v14 metrics
  const adjacency = new Map();
  const brokenImports = [];
  let staticEdges = 0;
  let dynamicEdges = 0;

  for (const absPath of allFilesToScan) {
    const relPath = toPosix(path.relative(root, absPath));
    const content = fs.readFileSync(absPath, "utf8");
    if (relPath.startsWith("module/")) {
      moduleFileCache.push({ relPath, content });
    }

    const { staticImports, dynamicImports } = extractModuleImports(content);
    const targets = [];

    for (const imp of staticImports) {
      staticEdges++;
      const resolved = path.resolve(path.dirname(absPath), imp.spec);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        brokenImports.push({ file: relPath, line: imp.line, spec: imp.spec, kind: "static" });
        errors.push({
          section: "imports",
          message: `Broken static import '${imp.spec}'`,
          file: relPath,
          line: imp.line
        });
      } else {
        targets.push(toPosix(path.relative(root, resolved)));
      }
    }

    for (const imp of dynamicImports) {
      dynamicEdges++;
      const resolved = path.resolve(path.dirname(absPath), imp.spec);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        brokenImports.push({ file: relPath, line: imp.line, spec: imp.spec, kind: "dynamic" });
        errors.push({
          section: "imports",
          message: `Broken dynamic import '${imp.spec}'`,
          file: relPath,
          line: imp.line
        });
      }
    }

    adjacency.set(relPath, targets);
  }

  const cycles = detectImportCycles(adjacency);
  for (const cycle of cycles) {
    warnings.push({
      section: "imports",
      message: `Static circular dependency: ${cycle.join(" -> ")}`
    });
  }

  const importsSection = {
    filesScanned: allFilesToScan.length,
    moduleFilesCount: moduleFileCache.length,
    staticEdges,
    dynamicEdges,
    brokenImports,
    cycles
  };

  // ── 3. Weapon Properties, Catalog Overlays, Psy Libraries & Books ───────
  const arrayLibSpecs = [
    { rel: "module/constants/aeldari-weapons.mjs", exports: ["AELDARI_WEAPONS", "MECHADENDRITE_WEAPONS"] },
    { rel: "module/constants/imperial-arsenal.mjs", exports: ["IMPERIAL_WEAPONS"] },
    { rel: "module/constants/mechanicum-arsenal.mjs", exports: ["MECHANICUM_WEAPONS"] },
    { rel: "module/constants/necrons/arsenal.mjs", exports: ["NECRON_WEAPONS"] },
    { rel: "module/constants/vehicle-weapons-library.mjs", exports: ["VEHICLE_WEAPONS"] },
    { rel: "module/nightlords/library.mjs", exports: ["NL_WEAPONS"] },
    { rel: "module/constants/psychic-powers-library.mjs", exports: ["PSYCHIC_POWERS_LIBRARY"] },
    { rel: "module/constants/weapon-mods-library.mjs", exports: ["WEAPON_MODS_LIBRARY"] },
    { rel: "module/constants/ammo-library.mjs", exports: ["AMMO_LIBRARY"] }
  ];
  const dwRel = "module/constants/demon-weapon.mjs";
  const blRel = "module/constants/bestiary-library.mjs";
  const aeldariPsyRel = "module/constants/aeldari-psy-library.mjs";
  const toadPsyRel = "module/constants/toad-psy-library.mjs";
  const itemPatchesRel = "module/constants/catalog/item-patches.mjs";
  const newItemsRel = "module/constants/catalog/new-items.mjs";
  const vehiclePatchesRel = "module/constants/catalog/vehicle-patches.mjs";
  const organizeRel = "module/seed/organize.mjs";

  const aeldariElitesRel = "module/constants/elite-archetypes-aeldari.mjs";
  const nlDataRel = "module/constants/nightlords-data.mjs";
  const patchLibPaths = [
    "module/constants/aeldari-armor.mjs",
    "module/constants/shields.mjs",
    "module/constants/power-armour-systems.mjs",
    "module/constants/armor-mods-library.mjs",
    "module/constants/gear-library.mjs",
    "module/constants/tools-library.mjs",
    "module/constants/chemistry-library.mjs",
    "module/constants/implants.mjs",
    "module/constants/ship-components.mjs",
    "module/constants/small-craft.mjs",
    "module/constants/vehicle-equipment.mjs"
  ];

  const [
    wpLoad,
    elitesLoad,
    aeldariElitesLoad,
    nlDataLoad,
    tmLoad,
    dwRes,
    blRes,
    aelPsyRes,
    toadPsyRes,
    itemPatchesRes,
    newItemsRes,
    vehiclePatchesRes,
    organizeRes,
    ...restLoads
  ] = await Promise.all([
    safeImport(path.join(root, "module/constants/weapon-properties.mjs")),
    safeImport(path.join(root, "module/constants/elite-archetypes.mjs")),
    safeImport(path.join(root, aeldariElitesRel)),
    safeImport(path.join(root, nlDataRel)),
    safeImport(path.join(root, "module/constants/talent-mechanics.mjs")),
    safeImport(path.join(root, dwRel)),
    safeImport(path.join(root, blRel)),
    safeImport(path.join(root, aeldariPsyRel)),
    safeImport(path.join(root, toadPsyRel)),
    safeImport(path.join(root, itemPatchesRel)),
    safeImport(path.join(root, newItemsRel)),
    safeImport(path.join(root, vehiclePatchesRel)),
    safeImport(path.join(root, organizeRel)),
    ...arrayLibSpecs.map(s => safeImport(path.join(root, s.rel))),
    ...patchLibPaths.map(rel => safeImport(path.join(root, rel)))
  ]);

  const arrayLibLoads = restLoads.slice(0, arrayLibSpecs.length);
  const patchLibLoads = restLoads.slice(arrayLibSpecs.length);
  const loadedMods = new Map();
  for (let i = 0; i < arrayLibSpecs.length; i++) loadedMods.set(arrayLibSpecs[i].rel, arrayLibLoads[i]);
  for (let i = 0; i < patchLibPaths.length; i++) loadedMods.set(patchLibPaths[i], patchLibLoads[i]);

  const weaponEntries = [];
  const bookEntries = [];

  for (let i = 0; i < arrayLibSpecs.length; i++) {
    const spec = arrayLibSpecs[i];
    const res = arrayLibLoads[i];
    if (res.missing) continue;
    if (res.error) {
      warnings.push({ section: "weaponProperties", message: `Could not import ${spec.rel}: ${res.error.message}`, file: spec.rel });
      continue;
    }
    for (const exportName of spec.exports) {
      const arr = res.mod[exportName];
      if (!Array.isArray(arr)) continue;
      for (const item of arr) {
        const sys = item?.system || {};
        if (sys.book) {
          bookEntries.push({ source: `${spec.rel}#${exportName}`, itemName: item?.name || "(unnamed)", book: sys.book });
        }

        const propKeys = [];
        if (Array.isArray(sys.weaponProps)) {
          if (exportName !== "PSYCHIC_POWERS_LIBRARY" || sys.weaponProps.length > 0) {
            propKeys.push(...extractPropKeys(sys.weaponProps));
          }
        }
        if (exportName === "WEAPON_MODS_LIBRARY") {
          propKeys.push(...extractPropKeys(sys.effects?.addProps));
          propKeys.push(...extractPropKeys(sys.effects?.removeProps));
        }
        if (exportName === "AMMO_LIBRARY") {
          propKeys.push(...extractPropKeys(sys.properties));
          if (Array.isArray(sys.condMods)) {
            for (const c of sys.condMods) propKeys.push(...extractPropKeys(c?.wp));
          }
        }
        if (propKeys.length > 0) {
          weaponEntries.push({
            source: `${spec.rel}#${exportName}`,
            itemName: item?.name || "(unnamed)",
            propKeys
          });
        }
      }
    }
  }

  // Raw psy libraries (AELDARI_PSY_RAW & TOAD_PSY_RAW)
  const rawPsyCounts = { aeldari: 0, toad: 0, malformed: 0 };
  for (const [label, res, rel, exportName] of [
    ["aeldari", aelPsyRes, aeldariPsyRel, "AELDARI_PSY_RAW"],
    ["toad", toadPsyRes, toadPsyRel, "TOAD_PSY_RAW"]
  ]) {
    if (res.missing) continue;
    if (res.error) {
      warnings.push({ section: "libraries", message: `Could not import ${rel}: ${res.error.message}`, file: rel });
      continue;
    }
    const raw = res.mod[exportName];
    if (!Array.isArray(raw)) {
      errors.push({ section: "libraries", message: `${exportName} is not an Array`, file: rel });
      continue;
    }
    rawPsyCounts[label] = raw.length;
    for (let idx = 0; idx < raw.length; idx++) {
      const row = raw[idx];
      if (!Array.isArray(row) || row.length < 5 || typeof row[0] !== "string" || !row[0].trim() || !row[4] || typeof row[4] !== "object") {
        rawPsyCounts.malformed++;
        errors.push({ section: "libraries", message: `${exportName}[${idx}] malformed tuple`, file: rel });
        continue;
      }
      const [name, , , , optsObj, profiles] = row;
      if (optsObj.book) {
        bookEntries.push({ source: `${rel}#${exportName}`, itemName: name, book: optsObj.book });
      }
      if (Array.isArray(optsObj.weaponProps) && optsObj.weaponProps.length > 0) {
        weaponEntries.push({
          source: `${rel}#${exportName}`,
          itemName: name,
          propKeys: extractPropKeys(optsObj.weaponProps)
        });
      }
      if (Array.isArray(profiles)) {
        for (const prof of profiles) {
          if (Array.isArray(prof?.weaponProps) && prof.weaponProps.length > 0) {
            weaponEntries.push({
              source: `${rel}#${exportName}`,
              itemName: `${name} > ${prof.name || "profile"}`,
              propKeys: extractPropKeys(prof.weaponProps)
            });
          }
        }
      }
    }
  }

  // Catalog overlays: item-patches.mjs, new-items.mjs, vehicle-patches.mjs
  const catalogStats = {
    itemPatchesPacks: 0,
    itemPatchesEntries: 0,
    deadItemPatches: 0,
    deadItemPatchKeys: [],
    newItemsPacks: 0,
    newItemsEntries: 0,
    vehiclePatchesEntries: 0
  };

  if (!itemPatchesRes.missing && !itemPatchesRes.error && itemPatchesRes.mod?.ITEM_PATCHES) {
    const patches = itemPatchesRes.mod.ITEM_PATCHES;
    const packEntries = Object.entries(patches);
    catalogStats.itemPatchesPacks = packEntries.length;
    for (const [packName, map] of packEntries) {
      if (!map || typeof map !== "object") continue;
      for (const [itemKey, patch] of Object.entries(map)) {
        catalogStats.itemPatchesEntries++;
        const s = patch?.system || {};
        if (s.book) {
          bookEntries.push({ source: `${itemPatchesRel}#${packName}`, itemName: itemKey, book: s.book });
        }
        const propKeys = [];
        if (packName === "weapons" || packName === "vehicle-weapons") {
          propKeys.push(...extractPropKeys(s.weaponProps));
        } else if (packName === "ammunition") {
          propKeys.push(...extractPropKeys(s.properties));
          if (Array.isArray(s.condMods)) {
            for (const c of s.condMods) propKeys.push(...extractPropKeys(c?.wp));
          }
        } else if (packName === "weapon-mods") {
          propKeys.push(...extractPropKeys(s.effects?.addProps));
          propKeys.push(...extractPropKeys(s.effects?.removeProps));
        }
        if (propKeys.length > 0) {
          weaponEntries.push({
            source: `${itemPatchesRel}#${packName}`,
            itemName: itemKey,
            propKeys
          });
        }
      }
    }

    // Cross-check ITEM_PATCHES keys against real libraries to flag dead patches
    const modOf = (rel) => loadedMods.get(rel)?.mod || {};
    const patchPackSpecs = [
      { pack: "weapons", libs: [modOf("module/constants/aeldari-weapons.mjs").AELDARI_WEAPONS, modOf("module/constants/aeldari-weapons.mjs").MECHADENDRITE_WEAPONS, modOf("module/constants/imperial-arsenal.mjs").IMPERIAL_WEAPONS, modOf("module/nightlords/library.mjs").NL_WEAPONS], type: "weapon" },
      { pack: "vehicle-weapons", libs: [modOf("module/constants/vehicle-weapons-library.mjs").VEHICLE_WEAPONS], type: "weapon" },
      { pack: "armor", libs: [modOf("module/constants/aeldari-armor.mjs").AELDARI_ARMOR, modOf("module/constants/imperial-arsenal.mjs").IMPERIAL_ARMOR], type: "armor" },
      { pack: "ammunition", libs: [modOf("module/constants/ammo-library.mjs").AMMO_LIBRARY], type: "ammo" },
      { pack: "shields", libs: [modOf("module/constants/shields.mjs").SHIELD_COMPENDIUM, modOf("module/constants/shields.mjs").ELDAR_SHIELDS], type: "forcefield", isRawShield: true },
      { pack: "armour-systems", libs: [modOf("module/constants/power-armour-systems.mjs").POWER_ARMOUR_SYSTEMS], type: "armorMod" },
      { pack: "armor-mods", libs: [modOf("module/constants/armor-mods-library.mjs").ARMOR_MODS_LIBRARY, modOf("module/nightlords/library.mjs").NL_ARMOR_MODS], type: "armorMod" },
      { pack: "weapon-mods", libs: [modOf("module/constants/weapon-mods-library.mjs").WEAPON_MODS_LIBRARY], type: "weaponMod" },
      { pack: "gear", libs: [modOf("module/constants/gear-library.mjs").GEAR_LIBRARY, modOf("module/constants/imperial-arsenal.mjs").IMPERIAL_GEAR, modOf("module/nightlords/library.mjs").NL_GEAR], type: "gear" },
      { pack: "tools", libs: [modOf("module/constants/tools-library.mjs").TOOLS_LIBRARY], type: "tool" },
      { pack: "chemistry", libs: [modOf("module/constants/chemistry-library.mjs").CHEMISTRY_LIBRARY], type: "drug" },
      { pack: "implants", libs: [modOf("module/constants/implants.mjs").IMPLANT_LIBRARY], type: "implant" },
      { pack: "ship-components", libs: [modOf("module/constants/ship-components.mjs").SHIP_COMPONENTS, modOf("module/constants/ship-components.mjs").SHIP_EQUIPMENT, modOf("module/nightlords/library.mjs").NL_SHIP_COMPONENTS], type: null },
      { pack: "small-craft", libs: [modOf("module/constants/small-craft.mjs").SMALL_CRAFT], type: "smallCraft" },
      { pack: "vehicle-equipment", libs: [modOf("module/constants/vehicle-equipment.mjs").VEHICLE_EQUIPMENT], type: "vehicleGear" }
    ];
    const normTxt = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
    const normFld = (f) => Array.isArray(f) ? f.map(normTxt).filter(Boolean).join("/") : normTxt(f);
    const keysByPack = new Map();
    for (const spec of patchPackSpecs) {
      const keys = new Set();
      for (const lib of spec.libs) {
        for (const item of lib || []) {
          if (!item?.name) continue;
          if (spec.isRawShield) {
            keys.add(item.name);
            keys.add(normTxt(item.name));
          } else {
            const t = item.type || spec.type || "";
            keys.add(`${t}|${item.name}`);
            keys.add(item.name);
            const fk = normFld(item.folder);
            if (fk) keys.add(`${t}|${item.name}|${fk}`);
          }
        }
      }
      keysByPack.set(spec.pack, keys);
    }
    const patchCheck = validateItemPatches(patches, keysByPack);
    catalogStats.deadItemPatches = patchCheck.metrics.deadCount;
    catalogStats.deadItemPatchKeys = patchCheck.metrics.deadKeys;
    errors.push(...patchCheck.errors);
    warnings.push(...patchCheck.warnings);
  } else if (itemPatchesRes.error) {
    warnings.push({ section: "libraries", message: `Could not import ${itemPatchesRel}: ${itemPatchesRes.error.message}`, file: itemPatchesRel });
  }

  if (!newItemsRes.missing && !newItemsRes.error && newItemsRes.mod?.NEW_ITEMS) {
    const newItems = newItemsRes.mod.NEW_ITEMS;
    const packEntries = Object.entries(newItems);
    catalogStats.newItemsPacks = packEntries.length;
    for (const [packName, list] of packEntries) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        catalogStats.newItemsEntries++;
        const s = item?.system || {};
        if (s.book) {
          bookEntries.push({ source: `${newItemsRel}#${packName}`, itemName: item?.name || "(unnamed)", book: s.book });
        }
        const propKeys = [];
        if (packName === "weapons" || packName === "vehicle-weapons" || item?.type === "weapon") {
          propKeys.push(...extractPropKeys(s.weaponProps));
        } else if (packName === "ammunition" || item?.type === "ammo") {
          propKeys.push(...extractPropKeys(s.properties));
          if (Array.isArray(s.condMods)) {
            for (const c of s.condMods) propKeys.push(...extractPropKeys(c?.wp));
          }
        } else if (packName === "weapon-mods" || item?.type === "weaponMod") {
          propKeys.push(...extractPropKeys(s.effects?.addProps));
          propKeys.push(...extractPropKeys(s.effects?.removeProps));
        }
        if (propKeys.length > 0) {
          weaponEntries.push({
            source: `${newItemsRel}#${packName}`,
            itemName: item?.name || "(unnamed)",
            propKeys
          });
        }
      }
    }
  } else if (newItemsRes.error) {
    warnings.push({ section: "libraries", message: `Could not import ${newItemsRel}: ${newItemsRes.error.message}`, file: newItemsRel });
  }

  if (!vehiclePatchesRes.missing && !vehiclePatchesRes.error && vehiclePatchesRes.mod?.VEHICLE_PATCHES) {
    const vPatches = vehiclePatchesRes.mod.VEHICLE_PATCHES;
    for (const [vehName, patch] of Object.entries(vPatches)) {
      catalogStats.vehiclePatchesEntries++;
      if (patch?.system?.book) {
        bookEntries.push({ source: `${vehiclePatchesRel}#VEHICLE_PATCHES`, itemName: vehName, book: patch.system.book });
      }
      collectRecursiveWeaponProps(patch, `${vehiclePatchesRel}#VEHICLE_PATCHES`, vehName, weaponEntries);
    }
  } else if (vehiclePatchesRes.error) {
    warnings.push({ section: "libraries", message: `Could not import ${vehiclePatchesRel}: ${vehiclePatchesRes.error.message}`, file: vehiclePatchesRel });
  }

  // Demon weapon tables
  if (!dwRes.missing && !dwRes.error && dwRes.mod?.DEMON_WEAPON_TABLES) {
    for (const [god, rows] of Object.entries(dwRes.mod.DEMON_WEAPON_TABLES)) {
      for (const row of rows || []) {
        const propKeys = [];
        if (row?.prop?.key) propKeys.push(row.prop.key);
        if (row?.prop?.extra?.key) propKeys.push(row.prop.extra.key);
        if (propKeys.length > 0) {
          weaponEntries.push({
            source: `${dwRel}#${god}`,
            itemName: row.name || god,
            propKeys
          });
        }
      }
    }
  } else if (dwRes.error) {
    warnings.push({ section: "weaponProperties", message: `Could not import ${dwRel}: ${dwRes.error.message}`, file: dwRel });
  }

  // Bestiary library inline weapons (recursive over kit)
  if (!blRes.missing && !blRes.error && Array.isArray(blRes.mod?.BESTIARY_LIBRARY)) {
    for (const npc of blRes.mod.BESTIARY_LIBRARY) {
      collectRecursiveWeaponProps(npc?.kit, `${blRel}#BESTIARY_LIBRARY`, npc?.name || "(npc)", weaponEntries);
    }
  } else if (blRes.error) {
    warnings.push({ section: "weaponProperties", message: `Could not import ${blRel}: ${blRes.error.message}`, file: blRel });
  }

  let weaponPropsSection = null;
  if (wpLoad.missing) {
    errors.push({ section: "weaponProperties", message: "Missing module/constants/weapon-properties.mjs" });
  } else if (wpLoad.error) {
    errors.push({ section: "weaponProperties", message: `Failed to import weapon-properties.mjs: ${wpLoad.error.message}` });
  } else {
    const wpCheck = validateWeaponPropsCrossCheck(wpLoad.mod.WEAPON_PROPERTIES, weaponEntries);
    weaponPropsSection = wpCheck.metrics;
    errors.push(...wpCheck.errors);
    warnings.push(...wpCheck.warnings);
  }

  // BOOKS (9 books in module/seed/organize.mjs) cross-check
  let booksSection = null;
  if (organizeRes.missing) {
    errors.push({ section: "books", message: "Missing module/seed/organize.mjs" });
  } else if (organizeRes.error) {
    errors.push({ section: "books", message: `Failed to import organize.mjs: ${organizeRes.error.message}` });
  } else {
    const booksCheck = validateBooksCrossCheck(organizeRes.mod.BOOKS, bookEntries);
    booksSection = booksCheck.metrics;
    errors.push(...booksCheck.errors);
    warnings.push(...booksCheck.warnings);
  }

  // ELITE_ARCHETYPES audit
  let elitesSection = null;
  if (elitesLoad.missing) {
    errors.push({ section: "elites", message: "Missing module/constants/elite-archetypes.mjs" });
  } else if (elitesLoad.error) {
    errors.push({ section: "elites", message: `Failed to import elite-archetypes.mjs: ${elitesLoad.error.message}` });
  } else {
    const externalTalentElites = new Set();
    if (!aeldariElitesLoad.missing && !aeldariElitesLoad.error && Array.isArray(aeldariElitesLoad.mod?.AELDARI_ELITES)) {
      for (const ae of aeldariElitesLoad.mod.AELDARI_ELITES) {
        if (ae?.name) externalTalentElites.add(ae.name.trim());
      }
    }
    if (!nlDataLoad.missing && !nlDataLoad.error && Array.isArray(nlDataLoad.mod?.NL?.necroStages) && nlDataLoad.mod.NL.necroStages.length > 0) {
      externalTalentElites.add("Некрокузнец");
    }
    const eliteCheck = validateElites(elitesLoad.mod.ELITE_ARCHETYPES, {
      traitOnlyElites: DEFAULT_TRAIT_ONLY_ELITES,
      externalTalentElites
    });
    elitesSection = eliteCheck.metrics;
    errors.push(...eliteCheck.errors);
    warnings.push(...eliteCheck.warnings);
  }

  // TALENT_MECH audit
  let talentMechSection = null;
  if (tmLoad.missing) {
    errors.push({ section: "talentMechanics", message: "Missing module/constants/talent-mechanics.mjs" });
  } else if (tmLoad.error) {
    errors.push({ section: "talentMechanics", message: `Failed to import talent-mechanics.mjs: ${tmLoad.error.message}` });
  } else {
    const tmCheck = validateTalentMech(tmLoad.mod.TALENT_MECH);
    talentMechSection = tmCheck.metrics;
    errors.push(...tmCheck.errors);
    warnings.push(...tmCheck.warnings);
  }

  // ── 4. HTML Escaping / XSS Heuristic Scanner (.mjs + .hbs) ──────────────
  const hbsAbs = walkFilesByExt(path.join(root, "templates"), ".hbs").sort();
  const hbsFileCache = hbsAbs.map(absPath => ({
    relPath: toPosix(path.relative(root, absPath)),
    content: fs.readFileSync(absPath, "utf8")
  }));
  const xssSection = scanXssHeuristics(moduleFileCache, { hbsFiles: hbsFileCache });
  if (xssSection.totalHits > 0) {
    warnings.push({
      section: "xss",
      message: `${xssSection.totalHits} potential unescaped HTML/XSS sink(s) across ${xssSection.filesAffected} file(s) (templates=${xssSection.byKind.htmlTemplate}, innerHTML=${xssSection.byKind.innerHtml}, hbs=${xssSection.byKind.hbsTripleStache})`
    });
  }

  // ── 5. Foundry v14 Readiness Metrics ────────────────────────────────────
  const v14Section = scanV14Readiness(moduleFileCache);
  if (v14Section.rawNewDialog > 0) {
    warnings.push({
      section: "v14Readiness",
      message: `${v14Section.rawNewDialog} raw AppV1 'new Dialog(' call(s) remaining across ${v14Section.rawNewDialogFiles.length} file(s)`
    });
  }
  if (v14Section.deprecatedRenderChatMessage > 0) {
    warnings.push({
      section: "v14Readiness",
      message: `${v14Section.deprecatedRenderChatMessage} deprecated 'renderChatMessage' hook registration(s) across ${v14Section.deprecatedRenderChatMessageFiles.length} file(s) (use 'renderChatMessageHTML')`
    });
  }

  // ── 6. CSS Custom Properties (--c-* / --cr-*) Validation ────────────────
  let cssTokensSection = null;
  const stylesDir = path.join(root, "styles");
  const tokensCssPath = path.join(stylesDir, "themes", "tokens.css");
  if (fs.existsSync(stylesDir) && fs.existsSync(tokensCssPath)) {
    const tokensCss = fs.readFileSync(tokensCssPath, "utf8");
    const cssAbs = walkFilesByExt(stylesDir, ".css").sort();
    const cssFiles = cssAbs.map(absPath => ({
      relPath: toPosix(path.relative(root, absPath)),
      content: fs.readFileSync(absPath, "utf8")
    }));
    const cssCheck = validateCssTokensFromSources(tokensCss, cssFiles);
    cssTokensSection = cssCheck.metrics;
    errors.push(...cssCheck.errors);
    warnings.push(...cssCheck.warnings);
  }

  // ── 7. Undeclared Identifier (ReferenceError) Scanner (via esbuild) ─────
  const undefSection = await scanUndeclaredIdentifiers(root, moduleFileCache);
  for (const hit of undefSection.hits) {
    errors.push({
      section: "undeclaredIdentifiers",
      file: hit.file,
      message: `Potential undeclared identifier(s) (ReferenceError): ${hit.ids.join(", ")}`
    });
  }

  return {
    targetDir: root,
    timestamp: new Date().toISOString(),
    ok: errors.length === 0,
    errors,
    warnings,
    sections: {
      manifest: manifestMetrics,
      imports: importsSection,
      libraries: {
        weaponProperties: weaponPropsSection,
        books: booksSection,
        rawPsy: rawPsyCounts,
        catalog: catalogStats,
        elites: elitesSection,
        talentMechanics: talentMechSection
      },
      xss: xssSection,
      v14Readiness: v14Section,
      cssTokens: cssTokensSection,
      undeclaredIdentifiers: undefSection
    },
    durationMs: Date.now() - startedAt
  };
}

const KNOWN_RUNTIME_GLOBALS = new Set([
  "undefined","null","true","false","NaN","Infinity","this","super","arguments","eval","globalThis","window","self",
  "Object","Array","String","Number","Boolean","Symbol","BigInt","Function","Date","RegExp","Error","AggregateError","TypeError","RangeError","SyntaxError","ReferenceError","URIError","EvalError",
  "Math","JSON","Reflect","Proxy","Promise","Map","Set","WeakMap","WeakSet","Intl","ArrayBuffer","SharedArrayBuffer","DataView",
  "Int8Array","Uint8Array","Uint8ClampedArray","Int16Array","Uint16Array","Int32Array","Uint32Array","Float32Array","Float64Array","BigInt64Array","BigUint64Array",
  "isNaN","isFinite","parseInt","parseFloat","encodeURI","decodeURI","encodeURIComponent","decodeURIComponent","escape","unescape","structuredClone","queueMicrotask","atob","btoa",
  "console","setTimeout","clearTimeout","setInterval","clearInterval","requestAnimationFrame","cancelAnimationFrame","performance","crypto","navigator","location","history","screen","localStorage","sessionStorage","indexedDB",
  "fetch","Headers","Request","Response","AbortController","AbortSignal","URL","URLSearchParams","Blob","File","FileReader","FormData","TextEncoder","TextDecoder","ReadableStream","WritableStream",
  "document","HTMLElement","HTMLInputElement","HTMLSelectElement","HTMLTextAreaElement","HTMLButtonElement","HTMLCanvasElement","HTMLImageElement","SVGElement","Element","Node","NodeList","DocumentFragment","NodeFilter",
  "Event","CustomEvent","MouseEvent","KeyboardEvent","PointerEvent","WheelEvent","DragEvent","FocusEvent","InputEvent","MutationObserver","ResizeObserver","IntersectionObserver",
  "getComputedStyle","matchMedia","CSS","Image","Audio","AudioContext","webkitAudioContext","OffscreenCanvas","Path2D","DOMParser","XMLSerializer","WebGLRenderingContext","WebGL2RenderingContext","Worker","alert","confirm","prompt","innerWidth","innerHeight","devicePixelRatio",
  "process","Buffer","DOMRect","Option","FileList","DataTransfer","ClipboardEvent","Range","Selection","createImageBitmap","AbortError",
  "if","else","for","while","do","switch","case","default","break","continue","return","throw","try","catch","finally","new","delete","typeof","void","in","of","instanceof","function","class","extends","static","get","set","async","await","yield","let","const","var","import","export","from","as","with","debugger","target","meta",
  "game","ui","canvas","Hooks","foundry","CONFIG","CONST","ChatMessage","Roll","DiceTerm","Die","Actor","Item","Scene","Token","TokenDocument","JournalEntry","Macro","Folder","Playlist","Combat","Combatant","ActiveEffect","User","TableResult","RollTable","MeasuredTemplate","AmbientLight","Wall","Drawing","Tile","Card","Cards","Region","Setting","ActiveEffectConfig",
  "Application","FormApplication","Dialog","ActorSheet","ItemSheet","JournalSheet","TextEditor","FilePicker","ImagePopout","CompendiumCollection","CompendiumFolderCollection","ChatPopout","Sound","AudioHelper","KeyboardManager","MouseInteractionManager","ContextMenu","Notifications",
  "fromUuid","fromUuidSync","renderTemplate","loadTemplates","Handlebars","jQuery","$","PIXI","THREE","gsap","socket","io","ProseMirror","tinymce","ClipperLib","Color","mergeObject","duplicate","deepClone","randomID","getProperty","setProperty","hasProperty","expandObject","flattenObject","diffObject","isEmpty","getRoute","saveDataToFile","readTextFromFile",
  "__WH_BUNDLED__","__WH_SEED_HASH__","__WH_CSS_MAP__","_uId"
]);

function stripJsLiteralsAndRegexes(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let prevTokenType = "punct";
  const tplStack = [];

  const canStartRegex = () => prevTokenType === "punct" || prevTokenType === "keyword";
  const consumeTplChunk = () => {
    while (i < n) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === "`") { i++; prevTokenType = "value"; return; }
      if (src[i] === "$" && src[i + 1] === "{") {
        tplStack.push(0);
        i += 2;
        out += "(";
        prevTokenType = "punct";
        return;
      }
      i++;
    }
  };

  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (c === "/" && c2 === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && c2 === "*") { i += 2; while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++; i += 2; out += " "; continue; }
    if (c === '"' || c === "'") {
      const q = c; i++; out += " ";
      while (i < n && src[i] !== q) { if (src[i] === "\\") i++; i++; }
      i++; prevTokenType = "value"; continue;
    }
    if (c === "`") { i++; out += " "; consumeTplChunk(); continue; }
    if (tplStack.length) {
      if (c === "{") { tplStack[tplStack.length - 1]++; out += c; i++; prevTokenType = "punct"; continue; }
      if (c === "}") {
        if (tplStack[tplStack.length - 1] === 0) {
          tplStack.pop(); out += ")"; i++;
          consumeTplChunk();
          continue;
        }
        tplStack[tplStack.length - 1]--; out += c; i++; prevTokenType = "value"; continue;
      }
    }
    if (c === "/" && c2 !== "/" && c2 !== "*" && canStartRegex()) {
      i++; out += " ";
      let inClass = false;
      while (i < n) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === "[") inClass = true;
        else if (src[i] === "]") inClass = false;
        else if (src[i] === "/" && !inClass) { i++; while (i < n && /[a-z]/i.test(src[i])) i++; break; }
        else if (src[i] === "\n") break;
        i++;
      }
      prevTokenType = "value"; continue;
    }
    if (/[A-Za-z_$]/.test(c) || (c === "\\" && c2 === "u")) {
      const ws = i;
      while (i < n) {
        if (src[i] === "\\" && src[i + 1] === "u") { i += 6; continue; }
        if (/[A-Za-z0-9_$]/.test(src[i])) { i++; continue; }
        break;
      }
      const word = src.slice(ws, i);
      out += word.includes("\\u") ? " _uId " : word;
      prevTokenType = REGEX_PRECEDING_KEYWORDS.has(word) ? "keyword" : "value";
      continue;
    }
    if (/[0-9]/.test(c)) {
      const ws = i;
      while (i < n && /[0-9a-fA-FxXoObB._]/.test(src[i])) i++;
      out += src.slice(ws, i);
      prevTokenType = "value";
      continue;
    }
    if (/\s/.test(c)) { out += c; i++; continue; }
    out += c;
    prevTokenType = (c === ")" || c === "]" || c === "}") ? "value" : (REGEX_PRECEDING_PUNCT.has(c) ? "punct" : "value");
    i++;
  }
  return out;
}

/**
 * Scan ESM files for undeclared free identifiers (ReferenceError bugs) using
 * esbuild's identifier mangler (any local/imported/exported symbol is mangled
 * or recorded, while undeclared identifiers survive verbatim).
 * Gracefully skips if `esbuild` is not installed.
 */
export async function scanUndeclaredIdentifiers(root, files) {
  let esbuild;
  try {
    esbuild = await import("esbuild");
  } catch {
    return { skipped: true, filesScanned: 0, hits: [] };
  }

  const hits = [];
  let filesScanned = 0;

  for (const entry of (files || [])) {
    const relPath = entry.relPath || "";
    const absPath = entry.absPath || path.join(root, relPath);
    if (!relPath.endsWith(".mjs") || !fs.existsSync(absPath)) continue;
    let code;
    try {
      const res = await esbuild.build({
        entryPoints: [absPath],
        bundle: true,
        write: false,
        format: "esm",
        minifyIdentifiers: true,
        minifyWhitespace: false,
        minifySyntax: false,
        logLevel: "silent",
        plugins: [{
          name: "external-all",
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => (
              args.kind === "entry-point" ? null : { path: args.path, external: true }
            ));
          }
        }]
      });
      code = res.outputFiles?.[0]?.text || "";
    } catch {
      continue;
    }
    filesScanned++;

    const stripped = stripJsLiteralsAndRegexes(code);
    const src = entry.content ?? fs.readFileSync(absPath, "utf8");
    const modDeclared = new Set();
    for (const m of stripped.matchAll(/\bimport\s+([^;]+?)\s+from\b/g)) {
      for (const id of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) modDeclared.add(id[1]);
    }
    for (const m of stripped.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
      modDeclared.add(m[1]);
    }
    for (const m of stripped.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
      for (const id of m[1].matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g)) modDeclared.add(id[1]);
    }

    const hasClassDecl = /\bclass\b/.test(stripped);
    const suspects = new Set();
    const re = /\b([A-Za-z_$][A-Za-z0-9_$]{3,})\b/g;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      const id = m[1];
      if (KNOWN_RUNTIME_GLOBALS.has(id) || modDeclared.has(id)) continue;
      const prevCh = stripped.slice(0, m.index).trimEnd().slice(-1);
      const nextRest = stripped.slice(m.index + id.length);
      if (prevCh === ".") continue;
      if (/^\s*:(?!\s*\/)/.test(nextRest)) continue;
      const beforeLine = stripped.slice(Math.max(0, m.index - 40), m.index);
      const isMethodHeader = /(?:^|[\n;{,])\s*(?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?$/.test(beforeLine) && /^\s*\(/.test(nextRest);
      const isClassField = hasClassDecl && /(?:^|[\n;{])\s*(?:static\s+)?$/.test(beforeLine) && /^\s*=[^=>]/.test(nextRest);
      if (isMethodHeader || isClassField) continue;
      if (/(?:^|[\n;])\s*$/.test(beforeLine) && /^\s*\*/.test(nextRest)) continue;
      suspects.add(id);
    }

    if (suspects.size) {
      const real = [];
      for (const id of suspects) {
        if (new RegExp(`(^|[\\n;{},])\\s*(?:static\\s+)?(?:async\\s+)?(?:get\\s+|set\\s+)?\\*?\\s*${id}\\s*\\(`).test(src)) continue;
        if (hasClassDecl && new RegExp(`(^|[\\n;{}])\\s*(?:static\\s+)?${id}\\s*=[^=>]`).test(src)) continue;
        real.push(id);
      }
      if (real.length) hits.push({ file: relPath, ids: real });
    }
  }

  return { skipped: false, filesScanned, hits };
}

/**
 * Format an `auditSystem()` result into a clean human-readable console report.
 * @param {object} report
 */
export function formatReport(report) {
  const lines = [];
  const hr = "=".repeat(76);
  const sub = "-".repeat(76);

  lines.push(hr);
  lines.push("  Warhammer DBC — Read-Only System Integrity & v14 Readiness Audit");
  lines.push(hr);
  lines.push(`Target   : ${report.targetDir}`);
  lines.push(`Duration : ${report.durationMs} ms`);

  const m = report.sections?.manifest;
  if (m) {
    lines.push("");
    lines.push("[1] Manifest & File Integrity (system.json)");
    lines.push(sub);
    lines.push(`  System ID        : ${m.id} (v${m.version}, Foundry min=${m.compatibility?.minimum ?? "?"} verified=${m.compatibility?.verified ?? "?"})`);
    lines.push(`  Entries          : esmodules=${m.esmodulesCount}, styles=${m.stylesCount}, languages=${m.languagesCount}`);
    lines.push(`  Automation CSS   : ${m.automationStylePresent ? "present (styles/automation.css)" : "MISSING (styles/automation.css)"}`);
    lines.push(`  DocumentTypes    : Actor=${m.actorTypesCount}, Item=${m.itemTypesCount}`);
    lines.push(`  Compendiums      : ${m.packsCount} packs (duplicates=${m.duplicatePacks.length}, invalidTypes=${m.invalidPackTypes.length})`);
    lines.push(`  Missing files    : ${m.missingFiles.length} (esmodules=${m.missingEsmodules.length}, languages=${m.missingLanguages.length}, styles=${m.missingStyles.length}, optionalStyles=${m.missingOptionalStyles?.length ?? 0})`);
  }

  const imp = report.sections?.imports;
  if (imp) {
    lines.push("");
    lines.push("[2] Static Import Graph & Circular Dependency Detector");
    lines.push(sub);
    lines.push(`  Files scanned  : ${imp.filesScanned} (.mjs, incl. ${imp.moduleFilesCount} in module/)`);
    lines.push(`  Import edges   : static=${imp.staticEdges}, dynamic=${imp.dynamicEdges}`);
    lines.push(`  Broken imports : ${imp.brokenImports.length}`);
    lines.push(`  Static cycles  : ${imp.cycles.length}`);
    for (const b of imp.brokenImports.slice(0, 15)) {
      lines.push(`    ERROR ${b.file}:${b.line} -> ${b.spec} (${b.kind})`);
    }
    for (const c of imp.cycles.slice(0, 10)) {
      lines.push(`    CYCLE ${c.join(" -> ")}`);
    }
  }

  const libs = report.sections?.libraries;
  if (libs) {
    lines.push("");
    lines.push("[3] Weapon Properties, Catalog, Books & Libraries Cross-Check");
    lines.push(sub);
    const wp = libs.weaponProperties;
    if (wp) {
      lines.push(`  WEAPON_PROPERTIES : ${wp.registryCount} defined keys`);
      lines.push(`  Weapon entries    : ${wp.weaponsChecked} items audited (${wp.totalPropRefs} weaponProps refs)`);
      lines.push(`  Unknown prop keys : ${wp.unknownProps.length}`);
      for (const [src, cnt] of Object.entries(wp.bySource)) {
        lines.push(`    - ${src}: ${cnt}`);
      }
    }
    if (libs.rawPsy) {
      lines.push(`  Raw Psy Libraries : AELDARI_PSY_RAW=${libs.rawPsy.aeldari}, TOAD_PSY_RAW=${libs.rawPsy.toad}, malformed=${libs.rawPsy.malformed}`);
    }
    if (libs.catalog) {
      const cat = libs.catalog;
      lines.push(`  Catalog Overlays  : itemPatches=${cat.itemPatchesEntries} (${cat.itemPatchesPacks} packs, dead=${cat.deadItemPatches ?? 0}), newItems=${cat.newItemsEntries} (${cat.newItemsPacks} packs), vehiclePatches=${cat.vehiclePatchesEntries}`);
    }
    if (libs.books) {
      const bk = libs.books;
      lines.push(`  BOOKS Registry    : ${bk.definedCount} books (${bk.totalBookRefs} refs, unknown=${bk.unknownBooks.length}, missingExpected=${bk.missingExpectedBooks.length})`);
      const bkSummary = Object.entries(bk.bookCounts)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      lines.push(`    Counts: ${bkSummary}`);
    }
    const el = libs.elites;
    if (el) {
      lines.push(`  ELITE_ARCHETYPES  : ${el.count} elites (${el.totalTraits} traits, ${el.totalTalents} talents)`);
      lines.push(`    XP parsed=${el.withXpCount}, GM-note=${el.withGmNoteCount}, unparsed=${el.unparsedReqCount}, missingReq=${el.missingReqCount}`);
      lines.push(`    Duplicates=${el.duplicateNames.length}, emptyTraits=${el.emptyTraitsCount}, emptyTalents=${el.emptyTalentsCount} (external/trait-only=${el.externalOrTraitOnlyTalentsCount ?? 0}), malformed=${el.malformedTraitsCount + el.malformedTalentsCount}`);
    }
    const tm = libs.talentMechanics;
    if (tm) {
      lines.push(`  TALENT_MECH       : ${tm.count} talent entries (invalid=${tm.invalidEntries.length})`);
      const keySummary = Object.entries(tm.keyUsage)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      lines.push(`    Keys: ${keySummary}`);
    }
  }

  const xss = report.sections?.xss;
  if (xss) {
    lines.push("");
    lines.push("[4] HTML Escaping / XSS Heuristic Scanner (.mjs + .hbs)");
    lines.push(sub);
    const bk = xss.byKind || {};
    lines.push(`  Potential XSS sinks : ${xss.totalHits} hit(s) across ${xss.filesAffected} file(s) (templates=${bk.htmlTemplate ?? 0}, innerHTML=${bk.innerHtml ?? 0}, hbs=${bk.hbsTripleStache ?? 0}; ${xss.hbsFilesScanned ?? 0} .hbs scanned)`);
    for (const rec of xss.perFile.slice(0, 12)) {
      const previewLines = rec.lines.slice(0, 6).join(",");
      const extra = rec.lines.length > 6 ? ",..." : "";
      lines.push(`    - ${rec.file}: ${rec.count} (lines ${previewLines}${extra})`);
    }
    if (xss.perFile.length > 12) {
      lines.push(`    ... +${xss.perFile.length - 12} more file(s)`);
    }
  }

  const v14 = report.sections?.v14Readiness;
  if (v14) {
    lines.push("");
    lines.push("[5] Foundry v14 Readiness Metrics");
    lines.push(sub);
    lines.push(`  jQuery selector .find(...) : ${v14.jqueryFind} (all .find() incl. arrays: ${v14.jqueryFindAll})`);
    lines.push(`  jQuery $(...) calls        : ${v14.jqueryDollar}`);
    lines.push(`  Dialogs                    : WhDialog=${v14.whDialog} (${v14.whDialogFiles} files), DialogV2=${v14.dialogV2}, raw AppV1 'new Dialog('=${v14.rawNewDialog} (${v14.rawNewDialogFiles.length} files)`);
    lines.push(`  Hooks("ready")             : total=${v14.hooksReadyTotal} (on=${v14.hooksReadyOn}, once=${v14.hooksReadyOnce})`);
    lines.push(`  Hooks("updateActor")       : total=${v14.hooksUpdateActorTotal} (on=${v14.hooksUpdateActorOn}, once=${v14.hooksUpdateActorOnce})`);
    lines.push(`  Deprecated renderChatMsg   : ${v14.deprecatedRenderChatMessage ?? 0} (${v14.deprecatedRenderChatMessageFiles?.length ?? 0} files)`);
  }

  const css = report.sections?.cssTokens;
  if (css) {
    lines.push("");
    lines.push("[6] CSS Custom Properties (--c-* / --cr-*) Validation");
    lines.push(sub);
    lines.push(`  Defined tokens   : ${css.definedCount} (in styles/themes/tokens.css)`);
    lines.push(`  Styles scanned   : ${css.cssFilesScanned} (.css, ${css.totalRefs} token refs)`);
    lines.push(`  Undefined tokens : ${css.undefinedTokens.length}`);
  }

  const undef = report.sections?.undeclaredIdentifiers;
  if (undef) {
    lines.push("");
    lines.push("[7] Undeclared Identifier (ReferenceError) Scanner");
    lines.push(sub);
    if (undef.skipped) {
      lines.push("  Status           : skipped (esbuild not installed)");
    } else {
      lines.push(`  Files scanned    : ${undef.filesScanned} (.mjs)`);
      lines.push(`  Suspect files    : ${undef.hits.length}`);
      for (const h of undef.hits.slice(0, 15)) {
        lines.push(`    ERROR ${h.file}: ${h.ids.join(", ")}`);
      }
    }
  }

  lines.push("");
  lines.push(hr);
  if (report.errors.length > 0) {
    lines.push("ERRORS:");
    for (const e of report.errors) {
      const loc = e.file ? ` (${e.file}${e.line ? `:${e.line}` : ""})` : "";
      lines.push(`  [ERR:${e.section}]${loc} ${e.message}`);
    }
  }
  if (report.warnings.length > 0) {
    lines.push("WARNINGS:");
    for (const w of report.warnings) {
      const loc = w.file ? ` (${w.file}${w.line ? `:${w.line}` : ""})` : "";
      lines.push(`  [WARN:${w.section}]${loc} ${w.message}`);
    }
  }
  lines.push(
    `SUMMARY: ${report.errors.length} error(s), ${report.warnings.length} warning(s) -> ${report.ok ? "PASS" : "FAIL"}`
  );
  lines.push(hr);
  return lines.join("\n");
}

// ── CLI Entrypoint ──────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      "Usage: node tools/validate-system.mjs [--target <path>] [--json] [--strict]\n" +
      `  --target <path>  Path to warhammer-dbc directory (default: ${DEFAULT_TARGET_DIR})\n` +
      "  --json           Print structured JSON report\n" +
      "  --strict         Exit non-zero on warnings as well as errors"
    );
    process.exit(0);
  }

  const report = await auditSystem(opts.target);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatReport(report));
  }

  const failed = report.errors.length > 0 || (opts.strict && report.warnings.length > 0);
  process.exit(failed ? 1 : 0);
}
